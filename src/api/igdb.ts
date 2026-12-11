import { Hono } from "hono";
import type { SpielDetail, SpielNachIgdbZeile } from "../db/games";
import type { KandidatZeile } from "../db/igdb";
import type { PlanArt } from "../db/plan";
import { heuteIso, metadatenAus, normalisiereTrefferliste, ordneKandidaten, suchWoerter, type IgdbKandidat } from "../domain/igdb";
import { anzeigeTitel, istErlaubtePlattform, plattformenAus, titelSchluessel } from "../domain/titel";
import { trefferStand, vorbereiteteWuensche } from "../domain/wunschliste";
import { IgdbKonfigError, IgdbRateError } from "../igdb/client";
import { AUFFRISCHEN_JE_AUFRUF, igdbAbgleichSchritt, igdbAuffrischSchritt, igdbPhysischSchritt, kandidatenSuchen, meldungFuer } from "../sync/igdb";
import { KeinePlattformError, zielAusIgdbId, type PlattformWahl } from "../sync/plan-ziel";
import type { AppEnv } from "../types";
import { eintragAntwort } from "./plans";
import { liesJson } from "./validierung";

/** Ein Zeitpunkt, wie D1 ihn mit `datetime('now')` schreibt (UTC). */
const D1_ZEITPUNKT = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/;

/**
 * Abschnitt 12: IGDB-Suche, Abgleich und Pruefansicht (7.6).
 *
 * Ohne Zugangsdaten antworten nur die Routen mit 503, die IGDB tatsaechlich
 * anfragen. Zaehlung, Pruefansicht, Ablehnen und Loesen arbeiten allein auf
 * der Datenbank - die Anwendung bleibt ohne IGDB benutzbar.
 */

export function kandidatAntwort(k: IgdbKandidat) {
	return {
		igdbId: k.igdbId,
		name: k.name,
		slug: k.slug,
		cover: k.coverUrl,
		erscheinungsdatum: k.releaseDate,
		plattformen: k.plattformen,
		typ: k.typ,
		kritik: k.criticScore === null ? null : { wert: k.criticScore, anzahl: k.criticScoreCount },
		spieler: k.userScore === null ? null : { wert: k.userScore, anzahl: k.userScoreCount },
	};
}

function kandidatZeileAntwort(z: KandidatZeile) {
	return {
		igdbId: z.igdb_id,
		name: z.name,
		slug: z.slug,
		cover: z.cover_url,
		erscheinungsdatum: z.release_date,
		plattformen: z.platforms ? z.platforms.split(",") : [],
		typ: z.game_type,
		kritik: z.critic_score === null ? null : { wert: z.critic_score, anzahl: z.critic_score_count },
		spieler: z.user_score === null ? null : { wert: z.user_score, anzahl: z.user_score_count },
	};
}

/** Zustand der IGDB-Verknuepfung eines Spiels, fuer das Spieldetail. */
export function igdbAntwort(spiel: SpielDetail["spiel"]) {
	return {
		id: spiel.igdb_id,
		slug: spiel.igdb_slug,
		quelle: spiel.igdb_matched_source,
		verknuepftAm: spiel.igdb_matched_at,
		aktualisiertAm: spiel.igdb_synced_at,
		gesuchtAm: spiel.igdb_checked_at,
		abgelehntAm: spiel.igdb_declined_at,
	};
}

/** Kritikerwertung mit Herkunft - oder null, nie 0 (Darstellungsregel in Abschnitt 13). */
export function kritikAntwort(spiel: SpielDetail["spiel"]) {
	if (spiel.critic_score === null) return null;
	return {
		wert: spiel.critic_score,
		anzahl: spiel.critic_score_count,
		quelle: spiel.critic_source,
		standVom: spiel.critic_updated_at,
	};
}

/** Spielerwertung (IGDB-Nutzer, Stufe 20k) - oder null, nie 0. */
export function spielerAntwort(spiel: SpielDetail["spiel"]) {
	if (spiel.user_score === null) return null;
	return { wert: spiel.user_score, anzahl: spiel.user_score_count };
}

export function ohneZugang(c: { json: (o: unknown, s: 503) => Response }) {
	return c.json({ fehler: "IGDB-Zugangsdaten sind nicht hinterlegt." }, 503);
}

export const igdbRoutes = new Hono<AppEnv>()
	/**
	 * Eingebaute Suche fuer Spieldetail, Pruefansicht und spaeter den Import
	 * (8.2). Dieselben Rueckfaelle und dieselbe Reihenfolge wie im Abgleich;
	 * `plattformen=PS4,PS5` zieht passende Kandidaten nach vorn.
	 */
	.get("/search", async (c) => {
		if (!c.var.igdb.konfiguriert()) return ohneZugang(c);
		const q = (c.req.query("q") ?? "").trim();
		if (q === "") return c.json({ treffer: [], weg: "keiner" });
		const plattformen = plattformenAus(c.req.query("plattformen") ?? "");
		try {
			const gefunden = await kandidatenSuchen(c.var.igdb, q);
			let { kandidaten, weg } = gefunden;
			const schluessel = titelSchluessel(gefunden.begriff);
			// Nachtrag f1b: Passt kein Titel genau, auch nach allen Wortteilen im
			// Slug - fuer Getipptes wie "marvels wol". Nur hier, in der Suche, die
			// jemand tippt; der Import-Abgleich bekommt keine Anfrage dazu. Scheitert
			// der Rueckfall, bleibt das Ergebnis davor stehen.
			if (!kandidaten.some((k) => titelSchluessel(k.name) === schluessel)) {
				try {
					const woerter = normalisiereTrefferliste(await c.var.igdb.slugWoerter(suchWoerter(q)));
					if (woerter.length > 0) {
						const bekannt = new Set(woerter.map((k) => k.igdbId));
						kandidaten = [...woerter, ...kandidaten.filter((k) => !bekannt.has(k.igdbId))];
						weg = "woerter";
					}
				} catch (fehler) {
					if (fehler instanceof IgdbKonfigError) throw fehler;
				}
			}
			const treffer = ordneKandidaten(schluessel, plattformen, kandidaten);
			// Nachtrag f1b/f1d: mit `wunsch=1` je Treffer, was schon da ist - genau
			// dieser Eintrag als Wunsch, in der Sammlung, aehnliche Wuensche.
			if (c.req.query("wunsch") !== "1") return c.json({ treffer: treffer.map(kandidatAntwort), weg });
			const [offen, bestand] = await Promise.all([
				c.var.repos.plan.offeneWunschtitel(),
				c.var.repos.ownership.bestandNachIgdb(treffer.map((k) => k.igdbId)),
			]);
			// Einmal je Suche vorbereitet, nicht je Treffer (Nachtrag f1f).
			const wuensche = vorbereiteteWuensche(offen);
			return c.json({ treffer: treffer.map((k) => ({ ...kandidatAntwort(k), ...trefferStand(k, wuensche, bestand) })), weg });
		} catch (fehler) {
			return c.json({ fehler: meldungFuer(fehler) }, 502);
		}
	})

	/**
	 * Der Inhalt eines Bundles (Nachtrag f1i, 9.1): Ist der IGDB-Treffer im
	 * Scanner eine Collection, fuehrt der Scanner zu ihren Spielen, statt die
	 * Collection als eigenes Spiel anzulegen (Entscheidung des Nutzers vom
	 * 28.11.2026).
	 *
	 * `spiele`: die Spiele der Sammlung im Bundle, ueber `game.igdb_id`.
	 * `fehlend` (Nachtrag f1j): die Eintraege, die die Sammlung nicht kennt -
	 * mit Name, Cover, Jahr und Plattformen, damit der Scanner sie anlegen
	 * kann. Hat ein Spiel der Sammlung denselben Titelschluessel, steht es als
	 * `gleichnamig` daran: Ankreuzen nimmt dann dieses Spiel, statt ein
	 * zweites anzulegen. Ein Eintrag, dessen Schluessel ein Spiel aus
	 * `spiele` traegt, faellt ganz weg - es steht schon da.
	 *
	 * Eine IGDB-Anfrage (`bundles = (:id)`, Plattformfilter, Zeitgrenze), dann
	 * EIN Lese-Batch (`bundleBestand`). Liest nur; kein Ereignis. 503 nur
	 * hier, wenn IGDB fehlt oder drosselt - die Oberflaeche faellt dann in
	 * die Suche in der Sammlung zurueck.
	 */
	.get("/bundle/:id/inhalt", async (c) => {
		const bundleId = Number(c.req.param("id"));
		if (!Number.isInteger(bundleId) || bundleId <= 0) return c.json({ fehler: "Ungültige IGDB-Id." }, 400);
		if (!c.var.igdb.konfiguriert()) return ohneZugang(c);
		let inhalt: IgdbKandidat[];
		try {
			// Dieselbe Normalisierung wie jeder Treffer: nur die vier Plattformen, keine Mods und Updates.
			inhalt = normalisiereTrefferliste(await c.var.igdb.bundleInhalt(bundleId));
		} catch (fehler) {
			const status = fehler instanceof IgdbKonfigError || fehler instanceof IgdbRateError ? 503 : 502;
			return c.json({ fehler: meldungFuer(fehler) }, status);
		}
		const schluesselVon = (k: IgdbKandidat) => titelSchluessel(anzeigeTitel(k.name));
		const { nachIgdb, nachTitel } = await c.var.repos.games.bundleBestand(
			inhalt.map((k) => k.igdbId),
			inhalt.map(schluesselVon),
		);
		const spiele = bundleSpiele(nachIgdb);
		const getroffen = new Set(nachIgdb.map((z) => z.igdb_id));
		const vorhanden = new Set(spiele.map((s) => s.spielId));
		const listeSchluessel = new Set(nachTitel.filter((z) => vorhanden.has(z.game_id)).map((z) => z.sort_title));
		const fehlend = inhalt
			.filter((k) => !getroffen.has(k.igdbId) && !listeSchluessel.has(schluesselVon(k)))
			.map((k) => {
				// Das erste gleichnamige Spiel, wie `spielNachIgdbId` das erste nimmt.
				const gleich = bundleSpiele(nachTitel.filter((z) => z.sort_title === schluesselVon(k)))[0] ?? null;
				return {
					igdbId: k.igdbId,
					titel: anzeigeTitel(k.name),
					bild: k.coverUrl,
					jahr: k.releaseDate ? k.releaseDate.slice(0, 4) : null,
					typ: k.typ,
					plattformen: k.plattformen,
					gleichnamig: gleich,
				};
			})
			.sort((a, b) => a.titel.localeCompare(b.titel, "de"));
		return c.json({ bundleId, imBundle: inhalt.length, spiele, fehlend });
	})

	.get("/status", async (c) => {
		return c.json({
			zugangsdaten: c.var.igdb.konfiguriert(),
			...(await c.var.repos.igdb.zaehlung()),
			...(await c.var.repos.igdb.discZaehlung()),
		});
	})

	/** Pruefansicht: Spiele ohne eindeutigen Treffer, mit Kandidaten. */
	.get("/offen", async (c) => {
		const limit = Math.min(100, Math.max(1, Number(c.req.query("limit")) || 20));
		const offset = Math.max(0, Number(c.req.query("offset")) || 0);
		const { spiele, kandidaten, gesamt } = await c.var.repos.igdb.offen(limit, offset);

		const jeSpiel = new Map<number, KandidatZeile[]>();
		for (const k of kandidaten) {
			const liste = jeSpiel.get(k.game_id);
			if (liste) liste.push(k);
			else jeSpiel.set(k.game_id, [k]);
		}

		return c.json({
			gesamt,
			limit,
			offset,
			spiele: spiele.map((s) => ({
				id: s.id,
				titel: s.title,
				plattformen: s.plattformen ? s.plattformen.split(",") : [],
				bild: s.icon_url,
				gesuchtAm: s.igdb_checked_at,
				kandidaten: (jeSpiel.get(s.id) ?? []).map(kandidatZeileAntwort),
			})),
		});
	})

	/** Ein Schritt des Abgleichs; die Oberflaeche ruft, solange `weiter` gilt. */
	.post("/abgleich", async (c) => {
		if (!c.var.igdb.konfiguriert()) return ohneZugang(c);
		const ergebnis = await igdbAbgleichSchritt(c.var.repos, c.var.igdb);
		return c.json(ergebnis, ergebnis.status === "fehler" ? 502 : 200);
	})

	/**
	 * Alle Spiele zur Pruefung zurueck in den Abgleich - nach einer besseren
	 * Suchregel, damit die gespeicherten Kandidaten nicht veralten. Fasst
	 * weder Verknuepfungen noch Ablehnungen an.
	 */
	.post("/erneut-suchen", async (c) => {
		const zurueckgesetzt = await c.var.repos.igdb.offeneZuruecksetzen();
		return c.json({ zurueckgesetzt });
	})

	/**
	 * Vorweg hebt jeder Schritt angekuendigte Spiele mit verstrichenem Datum
	 * auf `erschienen` (8.4, Stufe 15) - bis der Cron in Stufe 18 das
	 * taeglich tut. `erschienen` nennt die Anzahl.
	 */
	//
	// Ein Durchgang von Hand (Nachtrag 18n-b): Der erste Aufruf ohne `seit`
	// beginnt ihn und bekommt den Zeitpunkt zurueck, jeder weitere reicht ihn
	// mit. `nochOffen` zaehlt die verknuepften Spiele, die seitdem nicht
	// aufgefrischt wurden - die Oberflaeche ruft, bis es 0 ist. Bis dahin
	// holte jeder Klick 50 Spiele und sagte jedes Mal "50 von 50"; fuer 478
	// Spiele hiess das zehn Klicks ohne sichtbaren Fortschritt (24.10.2026).
	.post("/auffrischen", async (c) => {
		if (!c.var.igdb.konfiguriert()) return ohneZugang(c);
		// Ohne Koerper wie bisher: ein neuer Durchgang.
		const koerper = (c.req.header("content-type") ?? "").includes("json") ? await liesJson(c) : {};
		if (koerper === null) return c.json({ fehler: "Ungültiges JSON." }, 400);
		// Fehlt `seit`, beginnt ein Durchgang; ein ausdrueckliches null ist kein Zeitpunkt.
		if (koerper.seit !== undefined && (typeof koerper.seit !== "string" || !D1_ZEITPUNKT.test(koerper.seit))) {
			return c.json({ fehler: "seit muss ein Zeitpunkt wie 2026-10-24 10:45:05 sein." }, 400);
		}
		const seit = (koerper.seit as string | undefined) ?? (await c.var.repos.igdb.datenbankZeit());
		const erschienen = await c.var.repos.games.erschieneneFreigeben();
		const spiele = await c.var.repos.igdb.zumAuffrischenVor(seit, AUFFRISCHEN_JE_AUFRUF);
		const ergebnis = await igdbAuffrischSchritt(c.var.repos, c.var.igdb, AUFFRISCHEN_JE_AUFRUF, 0, spiele);
		const nochOffen = await c.var.repos.igdb.auffrischOffen(seit);
		return c.json({ ...ergebnis, erschienen, seit, nochOffen }, ergebnis.status === "fehler" ? 502 : 200);
	})

	/**
	 * Disc-Fassung aus IGDB (7.6, Stufe 14): ein Schritt, 50 Spiele in einer
	 * Anfrage; die Oberflaeche ruft, solange `weiter` gilt.
	 */
	.post("/physisch", async (c) => {
		if (!c.var.igdb.konfiguriert()) return ohneZugang(c);
		const ergebnis = await igdbPhysischSchritt(c.var.repos, c.var.igdb);
		return c.json(ergebnis, ergebnis.status === "fehler" ? 502 : 200);
	});

function spielId(c: { req: { param: (n: "id") => string } }): number | null {
	const id = Number(c.req.param("id"));
	return Number.isInteger(id) && id > 0 ? id : null;
}

/**
 * Abschnitt 12: /api/unmatched. Quelle `spiel` seit Stufe 9, `plan_*` und
 * die Liste aus v_ohne_igdb seit Stufe 11.
 */
export const unmatchedRoutes = new Hono<AppEnv>()
	/** Ansicht "Ohne Zuordnung" (8.3): v_ohne_igdb, abgelehnte nur mit `abgelehnte=1`. */
	.get("/", async (c) => {
		const zeilen = await c.var.repos.igdb.ohneZuordnung(c.req.query("abgelehnte") === "1");
		return c.json({
			eintraege: zeilen.map((z) => ({
				quelle: z.quelle,
				id: z.ref_id,
				titel: z.title,
				zustand: z.zustand,
				art: z.quelle.startsWith("plan_") ? z.quelle.slice(5) : null,
			})),
		});
	})

	/**
	 * Freitext-Eintrag einem IGDB-Treffer zuordnen (Stufe 11): Spiel
	 * wiederverwenden oder anlegen, Plattform "auto" (neueste), dann das Ziel
	 * umhaengen und title_raw leeren. Ein offener Eintrag derselben Art am
	 * Ziel ist ein Duplikat (409).
	 */
	.post("/:quelle{plan_(wunsch|todo|backlog|kauf)}/:id/link", async (c) => {
		const id = spielId(c);
		if (id === null) return c.json({ fehler: "Ungültige Id." }, 400);
		if (!c.var.igdb.konfiguriert()) return ohneZugang(c);
		const art = c.req.param("quelle").slice(5) as PlanArt;

		let koerper: unknown;
		try {
			koerper = await c.req.json();
		} catch {
			return c.json({ fehler: "Ungültiges JSON." }, 400);
		}
		const igdbId = Number((koerper as { igdbId?: unknown })?.igdbId);
		if (!Number.isInteger(igdbId) || igdbId <= 0) {
			return c.json({ fehler: "Feld 'igdbId' fehlt oder ist ungültig." }, 400);
		}
		// Plattform wie bei POST /api/plans: fehlt oder "auto" → die neueste.
		// Seit Stufe 19d sind "" und null abgewiesen, und der fehlende Schluessel
		// ist davon unterschieden (Abschnitt 5).
		const hatPlattform = koerper !== null && typeof koerper === "object" && "plattform" in koerper;
		const roh = (koerper as { plattform?: unknown }).plattform;
		let wahl: PlattformWahl = "auto";
		if (hatPlattform && (roh === null || roh === "")) {
			return c.json({ fehler: "Ein Eintrag braucht eine Plattform." }, 400);
		}
		if (typeof roh === "string" && roh !== "auto") {
			if (!istErlaubtePlattform(roh)) return c.json({ fehler: `Unbekannte Plattform: ${roh}` }, 400);
			wahl = roh;
		}

		const eintrag = await c.var.repos.plan.eintrag(id);
		if (!eintrag || eintrag.kind !== art) return c.json({ fehler: "Eintrag nicht gefunden." }, 404);
		if (eintrag.title_raw === null || eintrag.game_id !== null || eintrag.release_id !== null) {
			return c.json({ fehler: "Der Eintrag ist schon einem Spiel zugeordnet." }, 409);
		}

		let ergebnis: Awaited<ReturnType<typeof zielAusIgdbId>>;
		try {
			ergebnis = await zielAusIgdbId(c.var.repos, c.var.igdb, igdbId, wahl);
		} catch (fehler) {
			if (fehler instanceof IgdbKonfigError) return ohneZugang(c);
			// "auto" hat keine Plattform gefunden (Stufe 19d) - kein IGDB-Problem.
			if (fehler instanceof KeinePlattformError) return c.json({ fehler: fehler.message }, 400);
			return c.json({ fehler: meldungFuer(fehler) }, 502);
		}
		if (!ergebnis) return c.json({ fehler: "IGDB kennt diesen Eintrag nicht." }, 404);

		const doppelt = await c.var.repos.plan.offenerEintrag(art, ergebnis.ziel);
		if (doppelt !== null && doppelt !== id) {
			return c.json({ fehler: "Dafür gibt es schon einen offenen Eintrag.", eintragId: doppelt }, 409);
		}
		await c.var.repos.plan.zielSetzen(id, ergebnis.ziel);
		const zeile = await c.var.repos.plan.eintrag(id);
		if (!zeile) return c.json({ fehler: "Eintrag nicht gefunden." }, 404);
		return c.json({ ...eintragAntwort(zeile), spielAngelegt: ergebnis.spielAngelegt });
	})

	.post("/spiel/:id/link", async (c) => {
		const id = spielId(c);
		if (id === null) return c.json({ fehler: "Ungültige Id." }, 400);
		if (!c.var.igdb.konfiguriert()) return ohneZugang(c);

		let koerper: unknown;
		try {
			koerper = await c.req.json();
		} catch {
			return c.json({ fehler: "Ungültiges JSON." }, 400);
		}
		const igdbId = Number((koerper as { igdbId?: unknown })?.igdbId);
		if (!Number.isInteger(igdbId) || igdbId <= 0) {
			return c.json({ fehler: "Feld 'igdbId' fehlt oder ist ungültig." }, 400);
		}

		if (!(await c.var.repos.igdb.spiel(id))) return c.json({ fehler: "Spiel nicht gefunden." }, 404);

		let treffer: IgdbKandidat | undefined;
		try {
			treffer = normalisiereTrefferliste(await c.var.igdb.nachIds([igdbId]))[0];
		} catch (fehler) {
			if (fehler instanceof IgdbKonfigError) return ohneZugang(c);
			return c.json({ fehler: meldungFuer(fehler) }, 502);
		}
		if (!treffer) return c.json({ fehler: "IGDB kennt diesen Eintrag nicht." }, 404);

		await c.var.repos.igdb.verknuepfen(id, metadatenAus(treffer, heuteIso()), "manuell");
		return c.json({ id, igdb: kandidatAntwort(treffer) });
	})

	.delete("/spiel/:id/link", async (c) => {
		const id = spielId(c);
		if (id === null) return c.json({ fehler: "Ungültige Id." }, 400);
		if (!(await c.var.repos.igdb.verknuepfungLoesen(id))) {
			return c.json({ fehler: "Spiel nicht gefunden oder nicht verknüpft." }, 404);
		}
		return c.json({ id, geloest: true });
	})

	/** "Gibt es bei IGDB nicht" - eine gespeicherte Entscheidung. */
	.post("/spiel/:id/ablehnen", async (c) => {
		const id = spielId(c);
		if (id === null) return c.json({ fehler: "Ungültige Id." }, 400);
		if (!(await c.var.repos.igdb.ablehnen(id))) {
			return c.json({ fehler: "Spiel nicht gefunden oder bereits verknüpft." }, 404);
		}
		return c.json({ id, abgelehnt: true });
	})

	/** Ablehnung zuruecknehmen; der naechste Abgleich sucht erneut. */
	.post("/spiel/:id/suchen", async (c) => {
		const id = spielId(c);
		if (id === null) return c.json({ fehler: "Ungültige Id." }, 400);
		if (!(await c.var.repos.igdb.erneutSuchen(id))) {
			return c.json({ fehler: "Spiel nicht gefunden oder bereits verknüpft." }, 404);
		}
		return c.json({ id, freigegeben: true });
	});

/** Zeilen je Release zu Spielen mit ihren Releases, in der Reihenfolge der Abfrage. */
function bundleSpiele(zeilen: readonly SpielNachIgdbZeile[]) {
	const spiele: Array<{
		spielId: number;
		titel: string;
		bild: string | null;
		igdbId: number | null;
		releases: Array<{ releaseId: number; plattform: string; exemplare: number; ohneCode: number }>;
	}> = [];
	for (const z of zeilen) {
		let s = spiele.find((x) => x.spielId === z.game_id);
		if (!s) {
			s = { spielId: z.game_id, titel: z.title, bild: z.cover_url, igdbId: z.igdb_id, releases: [] };
			spiele.push(s);
		}
		if (z.release_id !== null && z.platform !== null) {
			s.releases.push({ releaseId: z.release_id, plattform: z.platform, exemplare: z.exemplare, ohneCode: z.ohne_code });
		}
	}
	return spiele;
}
