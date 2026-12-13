import { Hono } from "hono";
import {
	PLAN_ARTEN,
	PLAN_STATUS,
	type ErscheintBaldZeile,
	type KandidatZeile,
	type KaufKandidatZeile,
	type PlanArt,
	type PlanFelder,
	type PlanHerkunft,
	type PlanStatus,
	type PlanZeile,
	type PlanZiel,
} from "../db/plan";
import { IgdbKonfigError } from "../igdb/client";
import { meldungFuer } from "../sync/igdb";
import { KeinePlattformError, zielAmSpiel, zielAusIgdbId, type PlattformWahl } from "../sync/plan-ziel";
import { ERLAUBTE_PLATTFORMEN, istErlaubtePlattform, suchbar } from "../domain/titel";
import type { AppEnv } from "../types";
import { liesJson } from "./validierung";

/**
 * Absichten (Abschnitt 12): GET/POST/PATCH/DELETE /api/plans.
 *
 * Stufe 10 bedient die Wunschliste, Stufe 12 To-Do und Backlog, Stufe 15 die
 * Kaufliste; die Routen kennen alle vier Arten. PUT /reorder setzt die
 * manuelle Reihenfolge der To-Do-Liste, GET /api/backlog-candidates liest
 * v_backlog_kandidaten, GET /api/purchase-candidates v_kaufkandidaten und
 * GET /api/upcoming v_erscheint_bald.
 *
 * Kaufliste (Entscheidungen des Nutzers vom 16.09.2026): Ein Wunsch kommt als
 * Kopie auf die Kaufliste (neuer Eintrag, origin 'wunsch'), und ein
 * erledigter Kaufeintrag erledigt den offenen Wunsch am selben Ziel mit -
 * gekauft heisst erfuellt. "verworfen" laesst den Wunsch stehen.
 *
 * Sortierung und Filter laufen hier, nicht in SQL (5.2): Favoriten zuerst,
 * dann Spielerwertung ist der Standard (seit 20k; `kritik` sortiert nach der
 * Kritikerwertung, die bis dahin `wertung` hiess); To-Do steht nach Position.
 * Prioritaet und Rang gibt es seit Migration 0013 nicht mehr (Entscheidung
 * des Nutzers vom 15.09.2026).
 */

const SORTIERUNGEN = ["favorit", "wertung", "kritik", "titel", "angelegt", "release", "position", "preis"] as const;
type Sortierung = (typeof SORTIERUNGEN)[number];

/** Herkunft, die die Oberflaeche beim Anlegen eines Kaufeintrags nennen darf (Kandidaten, Stufe 15). */
const KAUF_HERKUNFT = ["luecke", "wunsch"] as const;

/** Plattformfilter: die vier Plattformen und "ohne" fuer Eintraege am Spiel oder Freitext. */
// Seit Stufe 19d ohne den Token "ohne": Jeder Eintrag haengt an einem Release
// und hat damit eine Plattform (Abschnitt 5).
const PLATTFORM_FILTER = ERLAUBTE_PLATTFORMEN;

type Koerper = Record<string, unknown>;

function ausWahl<T extends string>(wert: string | undefined, erlaubt: readonly T[]): T | undefined {
	return wert !== undefined && (erlaubt as readonly string[]).includes(wert) ? (wert as T) : undefined;
}

function idAus(roh: unknown): number | null {
	const id = Number(roh);
	return Number.isInteger(id) && id > 0 ? id : null;
}

/**
 * Prueft die aenderbaren Felder. Nur Felder, die im Koerper vorkommen,
 * landen im Ergebnis, damit PATCH einzelne Felder aendern kann.
 */
function pruefeFelder(k: Koerper): { felder: PlanFelder } | { fehler: string } {
	const felder: PlanFelder = {};

	if ("favorit" in k) {
		if (typeof k.favorit !== "boolean") return { fehler: "Feld 'favorit' muss true oder false sein." };
		felder.isFavorite = k.favorit;
	}
	if ("notiz" in k) {
		if (k.notiz === null || k.notiz === "") felder.note = null;
		else if (typeof k.notiz === "string") felder.note = k.notiz.trim();
		else return { fehler: "Notiz muss Text sein." };
	}
	if ("status" in k) {
		const status = ausWahl(typeof k.status === "string" ? k.status : undefined, PLAN_STATUS);
		if (!status) return { fehler: `Status muss einer von ${PLAN_STATUS.join(", ")} sein.` };
		felder.status = status;
	}
	if ("art" in k) {
		const art = ausWahl(typeof k.art === "string" ? k.art : undefined, PLAN_ARTEN);
		if (!art) return { fehler: `Art muss eine von ${PLAN_ARTEN.join(", ")} sein.` };
		felder.kind = art;
	}
	return { felder };
}

/**
 * Seit Stufe 19d gibt es kein "ohne Plattform" mehr - erst die Plattform
 * entscheidet ueber Luecke, Kauf und Preis (Abschnitt 5).
 */
const OHNE_PLATTFORM = "Ein Eintrag braucht eine Plattform.";

/**
 * Plattformwahl aus dem Koerper: fehlt → "auto" (neueste des Treffers bzw. der
 * Releases), sonst eine der vier. `undefined` im Ergebnis heisst "Feld nicht im
 * Koerper" - und das ist etwas anderes als ein ausdrueckliches `null`.
 *
 * SEIT STUFE 19D werden "" und null abgewiesen: Ein Eintrag haengt immer an
 * einem Release (Abschnitt 5, Entscheidung des Nutzers vom 27.09.2026). Die
 * Unterscheidung laeuft ueber `"plattform" in k`, nicht ueber `?? "auto"` -
 * letzteres wuerde fehlenden Schluessel und ausdrueckliches null gleich
 * behandeln und damit still einen Wert schreiben, wo der Aufrufer "ohne"
 * gesagt hat.
 */
function pruefePlattform(k: Koerper): { wahl: PlattformWahl | undefined } | { fehler: string } {
	if (!("plattform" in k)) return { wahl: undefined };
	if (k.plattform === null || k.plattform === "") return { fehler: OHNE_PLATTFORM };
	if (k.plattform === "auto") return { wahl: "auto" };
	if (typeof k.plattform === "string" && istErlaubtePlattform(k.plattform)) return { wahl: k.plattform };
	return { fehler: `Unbekannte Plattform: ${String(k.plattform)}` };
}

export function eintragAntwort(z: PlanZeile) {
	return {
		id: z.id,
		art: z.kind,
		status: z.status,
		titel: z.titel,
		spielId: z.spiel_id,
		releaseId: z.release_id,
		plattform: z.platform,
		bild: z.cover_url,
		kritik: z.critic_score,
		spieler: z.user_score,
		erscheinungsdatum: z.release_date,
		releaseStatus: z.release_status,
		favorit: z.is_favorite === 1,
		notiz: z.note,
		herkunft: z.origin,
		position: z.position,
		angelegtAm: z.created_at,
		erledigtAm: z.resolved_at,
		/** Eigene Bewertung am Release (4.2); bei To-Do und Backlog gekoppelt (5.5). */
		eigenerStatus: z.play_status,
		/** Offener Kaufeintrag am selben Ziel (Stufe 15); null, wenn keiner. */
		aufKaufliste: z.kauf_id,
		/** Disc oder digitale Berechtigung am Release - der Eintrag ist damit eigentlich erfuellt. */
		imBesitz: z.im_besitz === 1,
		/** Vermerk "geschnitten" am Release (Nachtrag f2f); false heisst "kein Vermerk", nie "ungeschnitten". */
		geschnitten: z.geschnitten === 1,
		/** Gebrauchtpreis am Eintrag (Stufe 20e); null heisst unbekannt, nie 0. */
		preisCents: z.preis_cents,
		preisAnbieter: z.preis_anbieter,
		preisUrl: z.preis_url,
		/** eBays Angebotskennung (Stufe 20h); null heisst: nicht verwerfbar. */
		preisItemId: z.preis_item_id,
		/** Wie viele Angebote hier verworfen sind - 0 heisst: nichts zurueckzunehmen. */
		preisVerworfen: z.preis_verworfen,
		/**
		 * Store-Preis (Stufe 21), getrennt vom Gebrauchtpreis - die beiden
		 * Kanaele werden nie zu einem Wert verrechnet (Abschnitt 6). `null`
		 * heisst "nicht gefragt oder kein Kaufknopf".
		 */
		store: storeAntwort(z),
	};
}

/**
 * Der Store-Preis einer Zeile, oder `null`.
 *
 * `produktName` steht nur da, wo Sonys Name vom eigenen Titel abweicht -
 * genau dort lohnt das Nachsehen, weil es eine andere Fassung sein kann
 * (gemessen am 02.10.2026: 20 von 57).
 */
export function storeAntwort(z: {
	titel?: string | null;
	store_price_cents: number | null;
	store_base_price_cents: number | null;
	store_is_sale: number | null;
	store_plus: number | null;
	store_produkt_name: string | null;
	psn_product_id: string | null;
	store_hoeher_id?: string | null;
}) {
	if (z.store_price_cents === null) return null;
	const name = z.store_produkt_name;
	const abweichend = name !== null && name.replace(/[™®©]/g, "").toLowerCase() !== (z.titel ?? "").toLowerCase();
	return {
		preisCents: z.store_price_cents,
		grundpreisCents: z.store_base_price_cents,
		imAngebot: z.store_is_sale === 1,
		imPlusKatalog: z.store_plus === 1,
		produktName: abweichend ? name : null,
		// Der Link fuehrt zur Fassung, deren Preis dasteht - bei einer
		// hoeheren (20j-d) also dorthin, nicht zur eigenen.
		produktId: z.store_hoeher_id ?? z.psn_product_id,
	};
}

export function kaufKandidatAntwort(k: KaufKandidatZeile) {
	return {
		quelle: k.quelle,
		planId: k.plan_id,
		releaseId: k.release_id,
		spielId: k.game_id,
		titel: k.title,
		plattform: k.platform,
		bild: k.cover_url,
		kritik: k.critic_score,
		spieler: k.user_score,
		favorit: k.is_favorite === 1,
		/** null heisst unbekannt - nie 0 (Darstellungsregel, Abschnitt 13). */
		besterGebrauchtpreisCents: k.bester_gebrauchtpreis_cents,
		gebrauchtpreisAnbieter: k.gebrauchtpreis_anbieter,
		gebrauchtpreisUrl: k.gebrauchtpreis_url,
		/** eBays Angebotskennung (Stufe 20h); null heisst: nicht verwerfbar. */
		gebrauchtpreisItemId: k.gebrauchtpreis_item_id,
		/** Wie viele Angebote hier verworfen sind - 0 heisst: nichts zurueckzunehmen. */
		gebrauchtpreisVerworfen: k.gebrauchtpreis_verworfen,
	};
}

function erscheintBaldAntwort(z: ErscheintBaldZeile) {
	return {
		planId: z.plan_id,
		art: z.kind,
		spielId: z.game_id,
		releaseId: z.release_id,
		titel: z.title,
		bild: z.cover_url,
		plattform: z.platform,
		erscheinungsdatum: z.release_date,
		favorit: z.is_favorite === 1,
	};
}

export function kandidatAntwort(k: KandidatZeile) {
	return {
		releaseId: k.release_id,
		spielId: k.game_id,
		titel: k.title,
		plattform: k.platform,
		bild: k.cover_url,
		kritik: k.critic_score,
		spieler: k.user_score,
		// Nachtrag f1e-b: nur PS Plus - die Zeile bietet "auf die Wunschliste" an.
		nurPlus: k.nur_plus === 1,
	};
}

type Eintrag = ReturnType<typeof eintragAntwort>;

const nachTitel = (a: Eintrag, b: Eintrag) => a.titel.localeCompare(b.titel, "de") || a.id - b.id;
// Hoechste Wertung zuerst; ohne Wertung ans Ende, dort nach Titel.
const nachWertung = (a: Eintrag, b: Eintrag) => (b.spieler ?? -1) - (a.spieler ?? -1) || nachTitel(a, b);
const nachKritik = (a: Eintrag, b: Eintrag) => (b.kritik ?? -1) - (a.kritik ?? -1) || nachTitel(a, b);

const vergleicher: Record<Sortierung, (a: Eintrag, b: Eintrag) => number> = {
	favorit: (a, b) => Number(b.favorit) - Number(a.favorit) || nachWertung(a, b),
	wertung: nachWertung,
	kritik: nachKritik,
	titel: nachTitel,
	// Juengste zuerst.
	angelegt: (a, b) => b.angelegtAm.localeCompare(a.angelegtAm) || b.id - a.id,
	// Neuestes Erscheinungsdatum zuerst (seit 20e-b, Entscheidung des Nutzers
	// vom 21.10.2026); ohne Datum ans Ende.
	release: (a, b) =>
		a.erscheinungsdatum === b.erscheinungsdatum
			? nachTitel(a, b)
			: a.erscheinungsdatum === null
				? 1
				: b.erscheinungsdatum === null
					? -1
					: b.erscheinungsdatum.localeCompare(a.erscheinungsdatum) || nachTitel(a, b),
	// Manuelle Reihenfolge (To-Do); ohne Position ans Ende, dort nach Id.
	position: (a, b) => (a.position ?? Infinity) - (b.position ?? Infinity) || a.id - b.id,
	// Guenstigstes zuerst; OHNE Preis ans Ende - "unbekannt" ist keine 0
	// (Abschnitt 3, dieselbe Regel wie bei der Kritikerwertung in 5.2).
	preis: (a, b) => (a.preisCents ?? Infinity) - (b.preisCents ?? Infinity) || nachTitel(a, b),
};

/** Plattformfilter aus `plattform=PS4,PS5`; leer heisst alle. */
function plattformFilter(roh: string | undefined): Set<string> {
	const werte = (roh ?? "").split(",").map((p) => p.trim().toUpperCase()).filter((p) => p !== "");
	return new Set(werte.filter((p) => (PLATTFORM_FILTER as readonly string[]).includes(p)));
}

function ohneZugang(c: { json: (o: unknown, s: 503) => Response }) {
	return c.json({ fehler: "IGDB-Zugangsdaten sind nicht hinterlegt." }, 503);
}

export const planRoutes = new Hono<AppEnv>()
	/**
	 * Unbekannte Filterwerte werden ignoriert wie bei /api/games; nur `kind`
	 * ist Pflicht, weil die Listen fachlich verschieden sind.
	 */
	.get("/", async (c) => {
		const kind = ausWahl(c.req.query("kind"), PLAN_ARTEN);
		if (!kind) return c.json({ fehler: `Parameter 'kind' muss einer von ${PLAN_ARTEN.join(", ")} sein.` }, 400);
		const status: PlanStatus | "alle" = c.req.query("status") === "alle" ? "alle" : "offen";
		const sortierung = ausWahl(c.req.query("sort"), SORTIERUNGEN) ?? (kind === "todo" ? "position" : "favorit");
		const nurFavoriten = c.req.query("favorit") === "1";
		const plattformen = plattformFilter(c.req.query("plattform"));
		// Teilstringsuche im Titel wie in der Sammlung - zum Wiederfinden in 300 Wuenschen.
		const suche = suchbar((c.req.query("suche") ?? "").trim());

		const zeilen = await c.var.repos.plan.liste(kind, status);
		const eintraege = zeilen
			.map((z) => eintragAntwort(z))
			.filter((e) => !nurFavoriten || e.favorit)
			.filter((e) => plattformen.size === 0 || (e.plattform !== null && plattformen.has(e.plattform)))
			.filter((e) => suche === "" || suchbar(e.titel).includes(suche))
			.sort(vergleicher[sortierung]);

		return c.json({ sortierung, plattformen: [...plattformen], suche, eintraege });
	})

	/**
	 * Anlegen. Genau eine Quelle: spielId, releaseId, igdbId oder titel.
	 *
	 * igdbId legt bei Bedarf ein Spiel an (Abschnitt 3) - oder verwendet das
	 * Spiel mit dieser IGDB-Id wieder. titel ist der Freitext ohne Zuordnung,
	 * den die Oberflaeche nur auf ausdrueckliche Anweisung schickt (8.2).
	 *
	 * Plattform (nur zu spielId und igdbId): fehlt sie oder ist "auto", wird
	 * die neueste der Releases beziehungsweise des IGDB-Eintrags genommen.
	 * Seit Stufe 19d werden "" und null mit 400 abgewiesen - ein Eintrag haengt
	 * immer an einem Release (Abschnitt 5). Findet auch "auto" keine Plattform,
	 * ist das ebenfalls 400 statt eines Eintrags am Spiel.
	 *
	 * Duplikate (Abschnitt 5): Ein offener Eintrag am Spiel und einer an einem
	 * seiner Releases sind zwei Aussagen und blockieren sich nicht; nur
	 * genau dasselbe Ziel derselben Art antwortet mit 409.
	 */
	.post("/", async (c) => {
		const k = await liesJson(c);
		if (!k) return c.json({ fehler: "Ungültiges JSON." }, 400);

		const art = ausWahl(typeof k.art === "string" ? k.art : undefined, PLAN_ARTEN);
		if (!art) return c.json({ fehler: `Feld 'art' muss eine von ${PLAN_ARTEN.join(", ")} sein.` }, 400);

		const quellen = (["spielId", "releaseId", "igdbId", "titel"] as const).filter(
			(q) => k[q] !== undefined && k[q] !== null && k[q] !== "",
		);
		if (quellen.length !== 1) {
			return c.json({ fehler: "Genau eines der Felder spielId, releaseId, igdbId oder titel angeben." }, 400);
		}

		const geprueft = pruefeFelder(k);
		if ("fehler" in geprueft) return c.json({ fehler: geprueft.fehler }, 400);
		const { isFavorite, note, status } = geprueft.felder;
		// "verworfen" beim Anlegen ist "nicht vorgesehen" fuer einen Backlog-
		// Kandidaten (Migration 0014); "erledigt" anzulegen ergibt keinen Sinn.
		if (status === "erledigt") return c.json({ fehler: "Ein Eintrag wird nicht als erledigt angelegt." }, 400);

		// Herkunft (Stufe 15): Die Kandidatenbloecke der Kaufliste nennen, woher
		// der Eintrag kommt; alles andere ist von Hand.
		let origin: PlanHerkunft = "manuell";
		if ("herkunft" in k && k.herkunft !== undefined && k.herkunft !== null) {
			const herkunft = ausWahl(typeof k.herkunft === "string" ? k.herkunft : undefined, KAUF_HERKUNFT);
			if (!herkunft) return c.json({ fehler: `Herkunft muss eine von ${KAUF_HERKUNFT.join(", ")} sein.` }, 400);
			if (art !== "kauf") return c.json({ fehler: "Eine Herkunft passt nur zur Kaufliste." }, 400);
			origin = herkunft;
		}

		const gepruefteWahl = pruefePlattform(k);
		if ("fehler" in gepruefteWahl) return c.json({ fehler: gepruefteWahl.fehler }, 400);
		if (gepruefteWahl.wahl !== undefined && (quellen[0] === "releaseId" || quellen[0] === "titel")) {
			return c.json({ fehler: "Eine Plattform passt nur zu spielId oder igdbId." }, 400);
		}
		const wahl: PlattformWahl = gepruefteWahl.wahl === undefined ? "auto" : gepruefteWahl.wahl;

		let ziel: PlanZiel;
		let spielAngelegt = false;
		switch (quellen[0]) {
			case "titel": {
				if (typeof k.titel !== "string" || k.titel.trim() === "") {
					return c.json({ fehler: "Feld 'titel' muss Text sein." }, 400);
				}
				ziel = { titleRaw: k.titel.trim() };
				break;
			}
			case "releaseId": {
				const releaseId = idAus(k.releaseId);
				if (releaseId === null) return c.json({ fehler: "Feld 'releaseId' ist ungültig." }, 400);
				if (!(await c.var.repos.ownership.releaseExistiert(releaseId))) {
					return c.json({ fehler: "Release nicht gefunden." }, 404);
				}
				ziel = { releaseId };
				break;
			}
			case "spielId": {
				const gameId = idAus(k.spielId);
				if (gameId === null) return c.json({ fehler: "Feld 'spielId' ist ungültig." }, 400);
				if (!(await c.var.repos.games.spielExistiert(gameId))) {
					return c.json({ fehler: "Spiel nicht gefunden." }, 404);
				}
				try {
					ziel = await zielAmSpiel(c.var.repos, gameId, wahl);
				} catch (fehler) {
					// "auto" ohne Releases und ohne IGDB-Plattform (Stufe 19d).
					if (fehler instanceof KeinePlattformError) return c.json({ fehler: fehler.message }, 400);
					throw fehler;
				}
				break;
			}
			case "igdbId": {
				const igdbId = idAus(k.igdbId);
				if (igdbId === null) return c.json({ fehler: "Feld 'igdbId' ist ungültig." }, 400);
				if (!c.var.igdb.konfiguriert()) return ohneZugang(c);

				let ergebnis: Awaited<ReturnType<typeof zielAusIgdbId>>;
				try {
					ergebnis = await zielAusIgdbId(c.var.repos, c.var.igdb, igdbId, wahl);
				} catch (fehler) {
					if (fehler instanceof IgdbKonfigError) return ohneZugang(c);
					if (fehler instanceof KeinePlattformError) return c.json({ fehler: fehler.message }, 400);
					return c.json({ fehler: meldungFuer(fehler) }, 502);
				}
				if (!ergebnis) return c.json({ fehler: "IGDB kennt diesen Eintrag nicht." }, 404);
				ziel = ergebnis.ziel;
				spielAngelegt = ergebnis.spielAngelegt;
				break;
			}
		}

		const doppelt = await c.var.repos.plan.offenerEintrag(art, ziel);
		if (doppelt !== null) {
			return c.json({ fehler: "Dafür gibt es schon einen offenen Eintrag.", eintragId: doppelt }, 409);
		}

		// Umhaengen statt doppelt (Nachtrag f1m, 5.5): To-Do heisst am_spielen,
		// Backlog pausiert - beides zugleich gibt es nicht. Haengt am Release
		// ein offener Eintrag der anderen Art, wird er umgehaengt; Favorit und
		// Notiz bleiben die des vorhandenen Eintrags, die der Anfrage gelten
		// nur fuer einen neuen. Die Antwort nennt die alte Art und Position
		// fuer "Rueckgaengig" (PATCH mit `art` und `position`).
		if ((art === "todo" || art === "backlog") && status !== "verworfen" && ziel.releaseId !== undefined) {
			const umgehaengt = await c.var.repos.kopplung.umhaengenStattDoppelt(ziel.releaseId, art);
			if (umgehaengt) {
				await c.var.repos.kopplung.statusNachListe(ziel.releaseId, art);
				const zeile = await c.var.repos.plan.eintrag(umgehaengt.id);
				if (!zeile) throw new Error("Eintrag nach dem Umhaengen nicht gefunden.");
				return c.json({ ...eintragAntwort(zeile), spielAngelegt, umgehaengt: umgehaengt.vorher }, 200);
			}
		}

		const id = await c.var.repos.plan.anlegen(art, ziel, origin, { isFavorite, note, status });
		// Kopplung (5.5): To-Do heisst am Spielen, Backlog pausiert - nur fuer offene Eintraege am Release.
		if ((art === "todo" || art === "backlog") && status !== "verworfen" && ziel.releaseId !== undefined) {
			await c.var.repos.kopplung.statusNachListe(ziel.releaseId, art);
		}
		const zeile = await c.var.repos.plan.eintrag(id);
		if (!zeile) throw new Error("Eintrag nach dem Anlegen nicht gefunden.");
		return c.json({ ...eintragAntwort(zeile), spielAngelegt }, 201);
	})

	/**
	 * Manuelle Reihenfolge (Stufe 12): { art, orderedIds } - die Oberflaeche
	 * schickt die ganze offene Liste in ihrer neuen Ordnung. Eine Id, die
	 * kein offener Eintrag der Art ist, ist ein Fehler (400), kein Sonderfall.
	 */
	.put("/reorder", async (c) => {
		const k = await liesJson(c);
		if (!k) return c.json({ fehler: "Ungültiges JSON." }, 400);
		const art = ausWahl(typeof k.art === "string" ? k.art : undefined, PLAN_ARTEN);
		if (!art) return c.json({ fehler: `Feld 'art' muss eine von ${PLAN_ARTEN.join(", ")} sein.` }, 400);
		if (!Array.isArray(k.orderedIds)) return c.json({ fehler: "Feld 'orderedIds' muss eine Liste von Ids sein." }, 400);
		const ids = k.orderedIds.map(idAus);
		if (ids.some((id) => id === null) || new Set(ids).size !== ids.length) {
			return c.json({ fehler: "orderedIds müssen eindeutige, positive Ids sein." }, 400);
		}

		const geordnet = await c.var.repos.plan.neuOrdnen(art, ids as number[]);
		if (geordnet === null) return c.json({ fehler: "Eine der Ids ist kein offener Eintrag dieser Liste." }, 400);
		return c.json({ art, geordnet });
	})

	/**
	 * Aendern. `plattform` haengt einen Eintrag um - an das Release dieser
	 * Plattform, das bei Bedarf entsteht.
	 *
	 * SEIT STUFE 19D ohne den Weg "zurueck ans Spiel": "" und null werden
	 * abgewiesen (Abschnitt 5). Freitext hat kein Spiel und deshalb keine
	 * Plattform - das ist der eine Fall, in dem es keine gibt, und er bleibt.
	 */
	.patch("/:id", async (c) => {
		const id = idAus(c.req.param("id"));
		if (id === null) return c.json({ fehler: "Ungültige Id." }, 400);
		const k = await liesJson(c);
		if (!k) return c.json({ fehler: "Ungültiges JSON." }, 400);
		const geprueft = pruefeFelder(k);
		if ("fehler" in geprueft) return c.json({ fehler: geprueft.fehler }, 400);
		const gepruefteWahl = pruefePlattform(k);
		if ("fehler" in gepruefteWahl) return c.json({ fehler: gepruefteWahl.fehler }, 400);

		const vorher = await c.var.repos.plan.eintrag(id);
		if (!vorher) return c.json({ fehler: "Eintrag nicht gefunden." }, 404);

		// Position (Nachtrag f1m): "Rueckgaengig" nach dem Umhaengen setzt den
		// Eintrag an seine alte Stelle auf To-Do zurueck, statt ans Ende. Nur
		// fuer einen offenen Eintrag, der danach auf To-Do steht.
		let position: number | undefined;
		if ("position" in k) {
			if (typeof k.position !== "number" || !Number.isInteger(k.position) || k.position < 1) {
				return c.json({ fehler: "Feld 'position' muss eine positive ganze Zahl sein." }, 400);
			}
			const artDanach = geprueft.felder.kind ?? vorher.kind;
			const statusDanach = geprueft.felder.status ?? vorher.status;
			if (artDanach !== "todo" || statusDanach !== "offen") {
				return c.json({ fehler: "Eine Position hat nur ein offener To-Do-Eintrag." }, 400);
			}
			position = k.position;
		}

		if (gepruefteWahl.wahl !== undefined) {
			if (vorher.spiel_id === null) return c.json({ fehler: "Freitext hat kein Spiel und deshalb keine Plattform." }, 400);
			let ziel: PlanZiel;
			try {
				ziel = await zielAmSpiel(c.var.repos, vorher.spiel_id, gepruefteWahl.wahl);
			} catch (fehler) {
				if (fehler instanceof KeinePlattformError) return c.json({ fehler: fehler.message }, 400);
				throw fehler;
			}
			const doppelt = await c.var.repos.plan.offenerEintrag(vorher.kind, ziel);
			if (doppelt !== null && doppelt !== id) {
				return c.json({ fehler: "Dafür gibt es schon einen offenen Eintrag.", eintragId: doppelt }, 409);
			}
			await c.var.repos.plan.zielSetzen(id, ziel);
		}

		await c.var.repos.plan.aendern(id, geprueft.felder, null, position);
		const zeile = await c.var.repos.plan.eintrag(id);
		if (!zeile) return c.json({ fehler: "Eintrag nicht gefunden." }, 404);
		// Kaufliste (Stufe 15): Ein erledigter Kauf erfuellt den offenen Wunsch am selben Ziel.
		let wuenscheErledigt = 0;
		if (zeile.kind === "kauf" && geprueft.felder.status === "erledigt" && vorher.status !== "erledigt") {
			const wuensche = await c.var.repos.plan.offeneAmZiel(["wunsch"], { releaseId: zeile.release_id, gameId: zeile.spiel_id });
			wuenscheErledigt = await c.var.repos.plan.erledigen(wuensche.map((w) => w.id), "kauf");
		}
		// Kopplung (5.5): Umhaengen oder Wiederoeffnen eines To-Do-/Backlog-Eintrags setzt den Status.
		const listeGeaendert = geprueft.felder.kind !== undefined || geprueft.felder.status === "offen" || gepruefteWahl.wahl !== undefined;
		if (listeGeaendert && zeile.status === "offen" && zeile.release_id !== null && (zeile.kind === "todo" || zeile.kind === "backlog")) {
			await c.var.repos.kopplung.statusNachListe(zeile.release_id, zeile.kind);
			const neu = await c.var.repos.plan.eintrag(id);
			return c.json({ ...eintragAntwort(neu ?? zeile), geaendert: true, wuenscheErledigt });
		}
		return c.json({ ...eintragAntwort(zeile), geaendert: true, wuenscheErledigt });
	})

	/**
	 * Loeschen - und Waisen aufraeumen (Stufe 12, Abschnitt 5): Ein Release,
	 * das nur fuer diesen Eintrag entstand, und ein Spiel ohne Release und
	 * ohne weiteren Eintrag gehen mit. Erledigte und verworfene Eintraege
	 * halten das Spiel, sie sind Historie.
	 */
	.delete("/:id", async (c) => {
		const id = idAus(c.req.param("id"));
		if (id === null) return c.json({ fehler: "Ungültige Id." }, 400);
		const vorher = await c.var.repos.plan.eintrag(id);
		if (!vorher || !(await c.var.repos.plan.loeschen(id))) return c.json({ fehler: "Eintrag nicht gefunden." }, 404);
		const waisen = await c.var.repos.games.waiseAufraeumen(vorher.spiel_id, vorher.release_id);
		return c.json({ id, geloescht: true, ...waisen });
	});

/** Use Case 5b: Kandidaten fuer den Backlog - im Besitz, nie angefasst (Abschnitt 11). */
export const backlogCandidateRoutes = new Hono<AppEnv>().get("/", async (c) => {
	const kandidaten = (await c.var.repos.plan.backlogKandidaten()).map(kandidatAntwort);
	const abgelehnt = await c.var.repos.plan.abgelehnteKandidaten();
	return c.json({ anzahl: kandidaten.length, abgelehnt, kandidaten });
});

/**
 * Use Case 6: Kandidaten fuer die Kaufliste (Abschnitt 11, Migration 0018) -
 * belegte Luecken ohne Kaufeintrag und offene Wuensche, die noch nicht
 * kopiert wurden; Angekuendigte fehlen (8.4).
 */
export const purchaseCandidateRoutes = new Hono<AppEnv>().get("/", async (c) => {
	const kandidaten = (await c.var.repos.plan.kaufKandidaten()).map(kaufKandidatAntwort);
	const luecken = kandidaten.filter((k) => k.quelle === "luecke").length;
	return c.json({ anzahl: kandidaten.length, luecken, wuensche: kandidaten.length - luecken, kandidaten });
});

/** Use Case 11: vorgemerkte Titel, die noch erscheinen (v_erscheint_bald). */
export const upcomingRoutes = new Hono<AppEnv>().get("/", async (c) => {
	const eintraege = (await c.var.repos.plan.erscheintBald()).map(erscheintBaldAntwort);
	return c.json({ anzahl: eintraege.length, eintraege });
});
