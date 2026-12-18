import { alarmKanal } from "../domain/preisalarm";
import { Hono } from "hono";
import { buendelAntwort, gebuendelteSeite, seitenParameter } from "./events";
import {
	BESITZ_FILTER,
	DISC_FILTER,
	JA_NEIN,
	PLATIN_FILTER,
	SORTIERUNGEN,
	SORTIER_NATUERLICH,
	type ReleaseZeile,
	type SpieleFilter,
} from "../db/games";
import { hintergrundAus } from "../db/hintergrund";
import { bildeGruppen } from "../domain/gruppen";
import { heuteIso, metadatenAus, normalisiereTrefferliste, type IgdbKandidat } from "../domain/igdb";
import { istPlayStatus } from "../domain/play-status";
import { anzeigeTitel, istErlaubtePlattform, titelSchluessel } from "../domain/titel";
import { IgdbKonfigError } from "../igdb/client";
import { meldungFuer, spielAbgleichen } from "../sync/igdb";
import type { AppEnv } from "../types";
import { platinAus } from "./antwort";
import { igdbAntwort, kritikAntwort, ohneZugang, spielerAntwort } from "./igdb";
import { exemplarAntwort } from "./ownership";
import { bewertungAntwort } from "./releases";

/**
 * Zuordnung von Trophaeenlisten zu Spielen und Releases.
 *
 * POST /zuordnung/gruppe ist eine Ergaenzung zu Abschnitt 12: Die dort
 * vorgesehene create-game legt je Trophaeeneintrag an, was bei GTA V drei
 * Aufrufe und drei Spiele ergaebe. Eine Gruppe ist aber ein Spiel mit
 * mehreren Releases.
 */
export const zuordnungRoutes = new Hono<AppEnv>()
	/** Gruppenvorschlaege, seitenweise. Schreibt nichts. */
	.get("/offen", async (c) => {
		const limit = Math.min(100, Math.max(1, Number(c.req.query("limit")) || 20));
		const offset = Math.max(0, Number(c.req.query("offset")) || 0);

		const eintraege = await c.var.repos.games.unzugeordnet();
		const gruppen = bildeGruppen(eintraege);

		return c.json({
			gesamt: gruppen.length,
			listenOffen: eintraege.length,
			limit,
			offset,
			gruppen: gruppen.slice(offset, offset + limit),
		});
	})

	/** Eine Gruppe bestaetigen: Spiel + Releases + Verknuepfungen. */
	.post("/gruppe", async (c) => {
		let koerper: unknown;
		try {
			koerper = await c.req.json();
		} catch {
			return c.json({ fehler: "Ungültiges JSON." }, 400);
		}

		const eingabe = koerper as {
			titel?: unknown;
			releases?: Array<{ npCommunicationId?: unknown; plattform?: unknown }>;
		};

		const titel = typeof eingabe.titel === "string" ? eingabe.titel.trim() : "";
		if (titel === "") return c.json({ fehler: "Feld 'titel' fehlt oder ist leer." }, 400);

		if (!Array.isArray(eingabe.releases) || eingabe.releases.length === 0) {
			return c.json({ fehler: "Mindestens ein Release wird gebraucht." }, 400);
		}

		const releases = [];
		for (const r of eingabe.releases) {
			if (typeof r?.npCommunicationId !== "string" || typeof r?.plattform !== "string") {
				return c.json({ fehler: "Jedes Release braucht npCommunicationId und plattform." }, 400);
			}
			if (!istErlaubtePlattform(r.plattform)) {
				return c.json({ fehler: `Unbekannte Plattform: ${r.plattform}` }, 400);
			}
			releases.push({ npCommunicationId: r.npCommunicationId, plattform: r.plattform });
		}

		// UNIQUE (game_id, platform, edition, region) laesst zwei Releases
		// derselben Plattform in einem Spiel nicht zu.
		const plattformen = releases.map((r) => r.plattform);
		if (new Set(plattformen).size !== plattformen.length) {
			return c.json(
				{ fehler: "Zwei Trophäenlisten beanspruchen dieselbe Plattform. Bitte getrennt anlegen." },
				400,
			);
		}

		const ergebnis = await c.var.repos.games.gruppeAnlegen(titel, releases);
		// Frisch zugeordnete Listen bekommen sofort ihre Vorbelegung (4.2)
		// und landen in der Pruefliste (8.1).
		await c.var.repos.playStatus.vorbelegen();
		await c.var.repos.review.einreihen();
		// Seit Stufe 18t-b gleich der IGDB-Abgleich fuer dieses eine Spiel
		// (Plan 16.2, Punkt 3) - derselbe Schritt wie nachts, also nur ein
		// eindeutiger Treffer wird verknuepft, sonst stehen die Kandidaten in
		// der Pruefansicht. Scheitert IGDB oder fehlt der Zugang, bleibt das
		// Spiel ungeprueft und der naechste Abgleich holt es; die Zuordnung
		// selbst gelingt trotzdem (7.6: IGDB-Fehler betreffen nur IGDB).
		let igdb: "verknuepft" | "vorgeschlagen" | "ohne_treffer" | "nicht_geprueft" = "nicht_geprueft";
		if (c.var.igdb.konfiguriert()) {
			try {
				igdb = await spielAbgleichen(c.var.repos, c.var.igdb, { id: ergebnis.gameId, title: titel, plattformen: plattformen.join(",") });
			} catch {
				igdb = "nicht_geprueft";
			}
		}
		return c.json({
			...ergebnis,
			igdb,
			nochOffen: await c.var.repos.games.anzahlUnzugeordnet(),
		});
	})

	/** Einzelne Liste einem bestehenden Release zuordnen. */
	.post("/liste/:npCommId", async (c) => {
		let koerper: unknown;
		try {
			koerper = await c.req.json();
		} catch {
			return c.json({ fehler: "Ungültiges JSON." }, 400);
		}

		const releaseId = Number((koerper as { releaseId?: unknown })?.releaseId);
		if (!Number.isInteger(releaseId) || releaseId <= 0) {
			return c.json({ fehler: "Feld 'releaseId' fehlt oder ist ungültig." }, 400);
		}

		if (await c.var.repos.trophies.releaseIstBelegt(releaseId)) {
			return c.json({ fehler: "Dieses Release trägt bereits eine Trophäenliste." }, 409);
		}

		const gesetzt = await c.var.repos.games.listeZuordnen(
			c.req.param("npCommId"),
			releaseId,
			"manuell",
		);
		if (!gesetzt) {
			return c.json({ fehler: "Liste unbekannt oder bereits zugeordnet." }, 409);
		}
		await c.var.repos.playStatus.vorbelegen();
		await c.var.repos.review.einreihen();

		return c.json({ zugeordnet: true, nochOffen: await c.var.repos.games.anzahlUnzugeordnet() });
	});

/** Nimmt einen Query-Wert nur an, wenn er in der erlaubten Liste steht; sonst undefined. */
function ausWahl<T extends string>(wert: string | undefined, erlaubt: readonly T[]): T | undefined {
	return wert !== undefined && (erlaubt as readonly string[]).includes(wert) ? (wert as T) : undefined;
}

function releaseAntwort(r: ReleaseZeile) {
	return {
		id: r.id,
		plattform: r.platform,
		discFassung: r.physical_release_status,
		fortschritt: r.progress_pct,
		platin: r.progress_pct === null ? null : platinAus(r.defined_platinum, r.earned_platinum),
		zuletztGespielt: r.last_played_at,
		status: r.play_status,
		exemplare: r.exemplare,
		// Discs ohne Code (Nachtrag f2a) - der Scanner bietet das Release trotz Disc an.
		ohneCode: r.ohne_code,
		// "kauf:psn,plus:nutzer" - die Herkunft entscheidet, ob die Oberflaeche
		// ein Loeschkreuz anbietet (7.7, Stufe 18c).
		digital: r.digital
			? r.digital.split(",").map((eintrag) => {
					const [quelle, herkunft] = eintrag.split(":");
					return { quelle, herkunft: herkunft === "psn" ? "psn" : "nutzer" };
				})
			: [],
	};
}

/**
 * Abschnitt 12: GET /api/games mit Filtern.
 *
 * Unbekannte Filterwerte werden ignoriert, nicht mit 400 beantwortet: Ein
 * alter Link mit einem Wert, den es nicht mehr gibt, soll die Liste zeigen,
 * nicht eine Fehlermeldung.
 */
export const gameRoutes = new Hono<AppEnv>()
	.get("/", async (c) => {
		const q = c.req.query();
		// Kommagetrennt, wie der Plattformfilter der Listen (`/api/plans`).
		// Unbekannte Werte fallen einzeln heraus; bleibt nichts uebrig, gilt
		// der Filter als nicht gesetzt.
		const plattformen = (q.platform ?? "").split(",").filter(istErlaubtePlattform);
		const sortierung = ausWahl(q.sort, SORTIERUNGEN) ?? "titel";
		const filter: SpieleFilter = {
			platform: plattformen.length > 0 ? plattformen : undefined,
			owned: ausWahl(q.owned, BESITZ_FILTER),
			played: ausWahl(q.played, JA_NEIN),
			platinum: ausWahl(q.platinum, PLATIN_FILTER),
			playStatus: istPlayStatus(q.playStatus) ? q.playStatus : undefined,
			physicalAvailable: ausWahl(q.physicalAvailable, DISC_FILTER),
			search: q.search ?? "",
			sort: sortierung,
			// Ohne Angabe die natuerliche Richtung des Kriteriums.
			richtung: q.richtung === "ab" || q.richtung === "auf" ? q.richtung : SORTIER_NATUERLICH[sortierung],
			// Hoechstens 100: Die Release-Abfrage bindet eine Id je Spiel, und D1
			// erlaubt 100 gebundene Werte je Statement (CLAUDE.md). Mit 200 kam
			// in der Produktion ein D1_ERROR zurueck, sobald so viele Spiele auf
			// einer Seite standen (gemessen am 18.09.2026: limit=150 -> 500).
			limit: Math.min(100, Math.max(1, Number(q.limit) || 50)),
			offset: Math.max(0, Number(q.offset) || 0),
		};
		const { zeilen, releases, gesamt } = await c.var.repos.games.spieleListe(filter);

		const releasesJeSpiel = new Map<number, ReleaseZeile[]>();
		for (const r of releases) {
			const liste = releasesJeSpiel.get(r.game_id);
			if (liste) liste.push(r);
			else releasesJeSpiel.set(r.game_id, [r]);
		}

		return c.json({
			gesamt,
			limit: filter.limit,
			offset: filter.offset,
			sort: filter.sort,
			spiele: zeilen.map((z) => ({
				id: z.id,
				titel: z.title,
				bild: z.cover_url ?? z.icon_url,
				cover: z.cover_url !== null,
				kritik: z.critic_score,
				spieler: z.user_score,
				zuletztGespielt: z.zuletzt_gespielt,
				spielzeitSekunden: z.spielzeit_s,
				erscheinungsdatum: z.release_date,
				releaseStatus: z.release_status,
				releases: (releasesJeSpiel.get(z.id) ?? []).map(releaseAntwort),
			})),
		});
	})

	/**
	 * Spiel von Hand anlegen, ohne Trophaeenliste.
	 *
	 * Zwei Wege: `titel` legt ein Spiel ohne IGDB-Eintrag an; `igdbId` legt es
	 * aus dem Treffer an und verknuepft es in einem Zug - Titel, Cover und
	 * Wertung kommen dann von IGDB, statt dass der Nutzer erst anlegt, ins
	 * Spieldetail geht und dort sucht (Rueckmeldung des Nutzers vom
	 * 18.09.2026). Kennt die Sammlung den IGDB-Eintrag schon, kommt dieses
	 * Spiel zurueck (200) statt eines Duplikats; das Release der Plattform
	 * entsteht dabei bei Bedarf.
	 *
	 * Gibt es schon ein Spiel mit demselben Titelschluessel, kommt 409 mit
	 * den Kandidaten zurueck - der Nutzer entscheidet, ob er ein Release
	 * dort anhaengt oder mit `trotzdem` ein zweites Spiel anlegt.
	 */
	.post("/", async (c) => {
		let koerper: unknown;
		try {
			koerper = await c.req.json();
		} catch {
			return c.json({ fehler: "Ungültiges JSON." }, 400);
		}
		const k = koerper as { titel?: unknown; plattform?: unknown; trotzdem?: unknown; igdbId?: unknown };

		if (typeof k?.plattform !== "string" || !istErlaubtePlattform(k.plattform)) {
			return c.json({ fehler: `Unbekannte Plattform: ${String(k?.plattform)}` }, 400);
		}

		let titel = typeof k?.titel === "string" ? k.titel.trim() : "";
		let treffer: IgdbKandidat | null = null;

		if (k.igdbId !== undefined && k.igdbId !== null) {
			const igdbId = Number(k.igdbId);
			if (!Number.isInteger(igdbId) || igdbId <= 0) {
				return c.json({ fehler: "Feld 'igdbId' ist ungültig." }, 400);
			}
			// Schon in der Sammlung: dieses Spiel nehmen, kein zweites anlegen.
			const vorhanden = await c.var.repos.games.spielNachIgdbId(igdbId);
			if (vorhanden !== null) {
				// `releaseNeu` (Nachtrag f1g): Ein Rueckgaengig im Scanner entfernt
				// ein hier entstandenes Release wieder, ein vorhandenes nicht.
				const { releaseId, neu } = await c.var.repos.games.releaseFuerPlattformMitAngabe(vorhanden, k.plattform);
				const spiel = await c.var.repos.igdb.spiel(vorhanden);
				return c.json({ spielId: vorhanden, releaseId, titel: spiel?.title ?? "", vorhanden: true, releaseNeu: neu });
			}
			try {
				treffer = normalisiereTrefferliste(await c.var.igdb.nachIds([igdbId]))[0] ?? null;
			} catch (fehler) {
				if (fehler instanceof IgdbKonfigError) return ohneZugang(c);
				return c.json({ fehler: meldungFuer(fehler) }, 502);
			}
			// normalisiereTrefferliste laesst nur PlayStation-Eintraege durch (7.6).
			if (!treffer) return c.json({ fehler: "IGDB kennt diesen Eintrag nicht." }, 404);
			titel = anzeigeTitel(treffer.name);
		}

		if (titel === "") return c.json({ fehler: "Feld 'titel' fehlt oder ist leer." }, 400);

		if (k.trotzdem !== true) {
			const kandidaten = await c.var.repos.games.spieleNachSchluessel(titelSchluessel(titel));
			if (kandidaten.length > 0) {
				return c.json(
					{
						fehler: "Ein Spiel mit diesem Titel gibt es schon.",
						kandidaten: kandidaten.map((g) => ({
							spielId: g.id,
							titel: g.title,
							plattformen: g.plattformen ? g.plattformen.split(",") : [],
						})),
					},
					409,
				);
			}
		}

		const ergebnis = await c.var.repos.games.spielAnlegen(titel, k.plattform);
		if (treffer) {
			await c.var.repos.igdb.verknuepfen(ergebnis.gameId, metadatenAus(treffer, heuteIso()), "manuell");
		}
		return c.json(
			{ spielId: ergebnis.gameId, releaseId: ergebnis.releaseId, titel, igdbVerknuepft: treffer !== null },
			201,
		);
	})
	/** Alle Zuordnungen als Tabelle. Abschnitt 12 ergaenzt. */
	.get("/uebersicht", async (c) => {
		const roh = c.req.query();
		const filter = (["alle", "mehrfach", "auffaellig"] as const).includes(
			roh.filter as "alle",
		)
			? (roh.filter as "alle" | "mehrfach" | "auffaellig")
			: "auffaellig";

		const { zeilen, gesamt } = await c.var.repos.games.uebersicht({
			filter,
			suche: roh.suche ?? "",
			limit: Math.min(500, Math.max(1, Number(roh.limit) || 100)),
			offset: Math.max(0, Number(roh.offset) || 0),
		});

		return c.json({
			gesamt,
			filter,
			zeilen: zeilen.map((z) => ({
				spielId: z.game_id,
				titel: z.title,
				releaseId: z.release_id,
				plattform: z.platform,
				rohTitel: z.title_name,
				fortschritt: z.progress_pct,
				struktur: z.struktur,
				hatPlatin: (z.defined_platinum ?? 0) > 0 && (z.earned_platinum ?? 0) > 0,
				releasesImSpiel: z.releases_im_spiel,
				strukturWeichtAb: z.strukturWeichtAb,
				ohneListe: z.ohneListe,
				titelWirktAbgekuerzt: z.titelWirktAbgekuerzt,
				schluesselVeraltet: z.schluesselVeraltet,
			})),
		});
	})

	/**
	 * Sortierschluessel aller Spiele neu berechnen.
	 *
	 * Noetig nach jeder Aenderung an der Titelnormalisierung: sort_title ist
	 * abgeleitet und veraltet sonst still, was die automatische Zuordnung
	 * unbrauchbar macht.
	 */
	.post("/schluessel-neu-berechnen", async (c) => {
		return c.json(await c.var.repos.games.sortierschluesselNeuBerechnen());
	})

	/** Abschnitt 12: Titel aendern. */
	.patch("/:id", async (c) => {
		const id = Number(c.req.param("id"));
		if (!Number.isInteger(id)) return c.json({ fehler: "Ungültige Id." }, 400);

		let koerper: unknown;
		try {
			koerper = await c.req.json();
		} catch {
			return c.json({ fehler: "Ungültiges JSON." }, 400);
		}

		const titel = typeof (koerper as { titel?: unknown })?.titel === "string"
			? ((koerper as { titel: string }).titel).trim()
			: "";
		if (titel === "") return c.json({ fehler: "Feld 'titel' fehlt oder ist leer." }, 400);

		if (!(await c.var.repos.games.umbenennen(id, titel))) {
			return c.json({ fehler: "Spiel nicht gefunden." }, 404);
		}
		return c.json({ id, titel });
	})

	/**
	 * Ein Release aus seinem Spiel herausloesen.
	 *
	 * Ergaenzung zu Abschnitt 12. Die einzige Route, die eine bestehende
	 * Zuordnung veraendert - auf ausdrueckliche Anweisung.
	 */
	.post("/release/:releaseId/abtrennen", async (c) => {
		const releaseId = Number(c.req.param("releaseId"));
		if (!Number.isInteger(releaseId)) return c.json({ fehler: "Ungültige Id." }, 400);

		let koerper: unknown;
		try {
			koerper = await c.req.json();
		} catch {
			return c.json({ fehler: "Ungültiges JSON." }, 400);
		}

		const titel = typeof (koerper as { titel?: unknown })?.titel === "string"
			? ((koerper as { titel: string }).titel).trim()
			: "";
		if (titel === "") return c.json({ fehler: "Feld 'titel' fehlt oder ist leer." }, 400);

		const ergebnis = await c.var.repos.games.releaseAbtrennen(releaseId, titel);
		if (!ergebnis) return c.json({ fehler: "Release nicht gefunden." }, 404);
		return c.json(ergebnis);
	})

	/** Verlauf eines Spiels (8.5): neueste zuerst, seitenweise ueber `vor`. */
	.get("/:id/events", async (c) => {
		const id = Number(c.req.param("id"));
		if (!Number.isInteger(id)) return c.json({ fehler: "Ungültige Id." }, 400);
		if (!(await c.var.repos.games.spielExistiert(id))) return c.json({ fehler: "Spiel nicht gefunden." }, 404);
		const { limit, vor } = seitenParameter(c.req.query(), 20);
		const { zeilen, weiter } = await gebuendelteSeite((n) => c.var.repos.events.fuerSpiel(id, n, vor), limit);
		return c.json({ limit, weiter, ereignisse: zeilen.map(buendelAntwort) });
	})

	.get("/:id", async (c) => {
		const id = Number(c.req.param("id"));
		if (!Number.isInteger(id)) return c.json({ fehler: "Ungültige Id." }, 400);

		const detail = await c.var.repos.games.spielDetail(id);
		if (!detail) return c.json({ fehler: "Spiel nicht gefunden." }, 404);
		const besitz = await c.var.repos.ownership.copiesForGame(id);
		// Spielzeit je Release (7.7, Stufe 18c) - ein Index-Lookup ueber
		// psn_played_title.release_id.
		const spielzeiten = new Map(
			(await c.var.repos.besitz.spielzeitenVonSpiel(id)).map((z) => [
				z.release_id,
				{
					sekunden: z.play_duration_s,
					anzahl: z.play_count,
					erstesSpielAm: z.first_played_at,
					letztesSpielAm: z.last_played_at,
				},
			]),
		);
		const bewertungen = new Map(
			(await c.var.repos.playStatus.fuerSpiel(id)).map((b) => [b.release_id, b] as const),
		);
		// Offene Absichten (Stufe 10): am Spiel oder an einem seiner Releases.
		const plaene = await c.var.repos.plan.offeneFuerSpiel(id);

		const gesehen = await c.var.repos.preisalarm.gesehen(detail.releases.map((r) => r.id));
		return c.json({
			id: detail.spiel.id,
			titel: detail.spiel.title,
			bild: detail.spiel.cover_url ?? detail.releases.find((r) => r.icon_url)?.icon_url ?? null,
			igdbId: detail.spiel.igdb_id,
			igdb: igdbAntwort(detail.spiel),
			/** Hintergrundbild (Nachtrag f2l): nur der gespeicherte Stand - gesucht wird ueber POST …/hintergrund/suchen. */
			hintergrund: hintergrundAus(detail.spiel),
			kritik: kritikAntwort(detail.spiel),
			spieler: spielerAntwort(detail.spiel),
			erscheinungsdatum: detail.spiel.release_date,
			releaseStatus: detail.spiel.release_status,
			plaene: plaene.map((p) => ({
				id: p.id,
				art: p.kind,
				releaseId: p.release_id,
				plattform: p.platform,
				favorit: p.is_favorite === 1,
				notiz: p.note,
			})),
			releases: detail.releases.map((r) => ({
				id: r.id,
				plattform: r.platform,
				edition: r.edition,
				region: r.region,
				discFassung: r.physical_release_status,
				discQuelle: r.physical_source,
				psnProductId: r.psn_product_id,
				/**
				 * Vermerk des Nutzers "nicht im Store" (Nachtrag 20j-c-b) - neben
				 * `store`, weil er auch an einem nie gefragten Release stehen kann
				 * und kein Befund des Laufs ist. null: nicht vermerkt.
				 */
				nichtImStoreAm: r.store_nicht_im_store_am,
				/**
				 * Gebrauchtpreis aus eBay (Stufe 20). `null` heisst unbekannt,
				 * nie 0; `rohangebote: 0` heisst, dass eBay in der
				 * Plattform-Kategorie gar nichts kennt - der Hinweis auf eine
				 * reine Download-Fassung (7.3).
				 */
				markt:
					r.markt_geprueft_am === null
						? null
						: {
								geprueftAm: r.markt_geprueft_am,
								rohangebote: r.markt_rohangebote,
								preisCents: r.preis_cents,
								anbieter: r.preis_anbieter,
								zustand: r.preis_zustand,
								url: r.preis_url,
								/** Was der Verwerfen-Knopf verwirft (Stufe 20h); null heisst: nicht verwerfbar. */
								itemId: r.preis_item_id,
								/** Wie viele Angebote hier verworfen sind - 0 heisst: nichts zurueckzunehmen. */
								verworfen: r.preis_verworfen,
							},
				/**
				 * Store-Preis (Stufe 21), neben dem Gebrauchtpreis und nie mit
				 * ihm verrechnet (Abschnitt 6). `befund` sagt, warum kein Preis
				 * da ist, statt ihn als 0 auszugeben.
				 */
				store:
					r.store_geprueft_am === null
						? null
						: {
								geprueftAm: r.store_geprueft_am,
								befund: r.store_befund,
								preisCents: r.store_price_cents,
								grundpreisCents: r.store_base_price_cents,
								imAngebot: r.store_is_sale === 1,
								imPlusKatalog: r.store_plus === 1,
								produktName: r.store_produkt_name,
								produktId: r.psn_product_id,
								conceptId: detail.spiel.store_concept_id,
								/**
								 * Die hoehere Fassung, deren Preis oben steht (20j-d) -
								 * null, wenn die eigene gilt. `eigenCents` ist der
								 * aktuelle Preis der eigenen, `eigenGrundspiel` ob sie
								 * das automatische Grundspiel ist (null: unbekannt).
								 */
								hoeher:
									r.store_hoeher_id === null || r.store_eigen_cents === null
										? null
										: {
												produktId: r.store_hoeher_id,
												name: r.store_hoeher_name,
												eigenCents: r.store_eigen_cents,
												eigenGrundspiel: r.store_eigen_grundspiel === null ? null : r.store_eigen_grundspiel === 1,
											},
							},
				/**
				 * Preisalarm (Stufe 20g): nur bei offener Absicht - die Grenze
				 * wirkt sonst nicht und steht deshalb auch nicht da. `kanal` ist
				 * der Kanal, der gerade alarmiert, zur Lesezeit bestimmt;
				 * `aktuellCents` der Preis, an dem die Grenze misst (null:
				 * unbekannt).
				 */
				preisalarm:
					r.absicht_offen !== 1
						? null
						: (() => {
								const kanal = alarmKanal(r.physical_release_status, r.kauf_verworfen === 1, r.hat_gebraucht === 1);
								return {
									grenzeCents: r.preis_grenze_cents,
									kanal,
									aktuellCents: kanal === "gebraucht" ? r.gebraucht_tiefst_cents : r.store_price_cents,
									// Der Haken, solange er sich zuruecknehmen laesst (06.11.2026).
									gesehen: gesehen.get(r.id) ?? null,
								};
							})(),
				trophaeen:
					r.np_communication_id === null
						? null
						: {
								npCommunicationId: r.np_communication_id,
								rohTitel: r.title_name,
								/**
								 * Die Plattformen, fuer die Sony die Liste fuehrt (nur die
								 * vier erlaubten) - nennt sie mehrere, laesst sich das
								 * Release umstellen (Nachtrag f1z, 7.2).
								 */
								plattformen: (r.trophy_platform ?? "").split(",").filter(istErlaubtePlattform),
								fortschritt: r.progress_pct,
								platin: platinAus(r.defined_platinum, r.earned_platinum),
								erspielt: {
									bronze: r.earned_bronze,
									silber: r.earned_silver,
									gold: r.earned_gold,
									platin: r.earned_platinum,
								},
								definiert: {
									bronze: r.defined_bronze,
									silber: r.defined_silver,
									gold: r.defined_gold,
									platin: r.defined_platinum,
								},
								zuletztGespielt: r.last_played_at,
							},
				bewertung: bewertungen.has(r.id) ? bewertungAntwort(bewertungen.get(r.id)!) : null,
				exemplare: besitz.exemplare
					.filter((e) => e.release_id === r.id)
					.map((e) => ({
						...exemplarAntwort(e),
						// Andere Spiele derselben Huelle (Nachtrag f1h): gleicher Code, eine Disc.
						gleicheHuelle: besitz.gleicheHuelle
							.filter((h) => e.ean !== null && h.ean === e.ean)
							.map((h) => ({ spielId: h.game_id, titel: h.title, plattform: h.platform })),
					})),
				digital: besitz.digital
					.filter((d) => d.release_id === r.id)
					// `auchPlattform` (Nachtrag f1o): Plattform, die derselbe Kauf
					// zusaetzlich abdeckt, null heisst keine erkannt;
					// `auchPlattformNein`: vom Nutzer abgelehnt.
					.map((d) => ({
						id: d.id,
						quelle: d.source,
						erworbenAm: d.acquired_at,
						herkunft: d.herkunft,
						auchPlattform: d.auch_plattform,
						auchPlattformNein: d.auch_plattform_nein,
					})),
				// Spielzeit aus PSN (7.7, Stufe 18c). null heisst "unbekannt" -
				// PS3 und Vita liefern grundsaetzlich keine.
				spielzeit: spielzeiten.get(r.id) ?? null,
				/**
				 * Vermerk "Gespielt ohne Besitz" (Nachtrag f1u). Hinter Besitz
				 * nicht gezeigt - eine Lesebedingung, kein Schreibpfad: Kein
				 * Erfassungsweg muss vom Vermerk wissen, und nach dem Entfernen
				 * des Besitzes steht er wieder da. null: nicht vermerkt.
				 */
				ohneBesitzAm:
					besitz.exemplare.some((e) => e.release_id === r.id) || besitz.digital.some((d) => d.release_id === r.id)
						? null
						: r.ohne_besitz_am,
				/** Vermerk "geschnitten" des Nutzers (Nachtrag f2f); false heisst "kein Vermerk", nie "ungeschnitten". */
				geschnitten: r.geschnitten === 1,
			})),
		});
	})

	/** Spiel loeschen; Trophaeenlisten fallen in die Zuordnung zurueck. */
	.delete("/:id", async (c) => {
		const id = Number(c.req.param("id"));
		if (!Number.isInteger(id)) return c.json({ fehler: "Ungültige Id." }, 400);

		const ergebnis = await c.var.repos.games.spielLoeschen(id);
		if (!ergebnis) return c.json({ fehler: "Spiel nicht gefunden." }, 404);
		return c.json({ id, geloescht: true, ...ergebnis });
	});
