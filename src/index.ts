import { Hono } from "hono";
import { csrf } from "hono/csrf";
import { deviationRoutes } from "./api/deviations";
import { eventRoutes } from "./api/events";
import { feedRoutes, releasePreiseRoutes, releaseTrophaeenRoutes } from "./api/feed";
import { backupRoutes, exportRoutes } from "./api/export";
import { preisalarmRoutes } from "./api/preisalarm";
import { betriebRoutes } from "./api/betrieb";
import { digitalEntitlementRoutes, physicalCopyRoutes } from "./api/ownership";
import { hintergrundRoutes } from "./api/hintergrund";
import { igdbRoutes, unmatchedRoutes } from "./api/igdb";
import { importRoutes } from "./api/imports";
import { gapRoutes } from "./api/gaps";
import { marktRoutes } from "./api/markt";
import { backlogCandidateRoutes, planRoutes, upcomingRoutes } from "./api/plans";
import { kaeufeRoutes } from "./api/kaeufe";
import { ohneBesitzRoutes, releaseOhneBesitzRoutes } from "./api/ohne-besitz";
import { psnRoutes } from "./api/psn";
import { releaseRoutes } from "./api/releases";
import { reviewRoutes } from "./api/review";
import { scanRoutes } from "./api/scan";
import { jahreRoutes, statsRoutes } from "./api/stats";
import { storeRoutes } from "./api/store";
import { gameRoutes, zuordnungRoutes } from "./api/zuordnung";
import { createRepositories } from "./db";
import type { CronLage } from "./db/cron-lage";
import { erstelleEbayClient, zugangAus as ebayZugangAus, type EbayClient } from "./ebay/client";
import { erstelleUpcitemdbClient, type UpcitemdbClient } from "./ean/upcitemdb";
import { erstelleIgdbClient, zugangAus, type IgdbClient } from "./igdb/client";
import { erstellePsnClient, type PsnClient } from "./psn/client";
import { erstelleStoreClient, type StoreClient } from "./psn/store";
import { heuteIso } from "./domain/igdb";
import { bereichFuerAusdruck, cronFakt, cronLogzeile, cronSchritt, lageLesen } from "./sync/cron";
import type { AppEnv } from "./types";

/**
 * Baut die Anwendung.
 *
 * PSN- und IGDB-Client werden hereingereicht, damit Tests sie ersetzen
 * koennen - kein Test darf eine externe Schnittstelle tatsaechlich aufrufen.
 *
 * Der IGDB-Client lebt je Worker-Instanz, nicht je Anfrage: Er haelt das
 * Twitch-Token im Speicher (Abschnitt 7.6).
 */
export function createApp(
	psnFactory: () => PsnClient = () => erstellePsnClient(),
	igdbFactory: (env: Env) => IgdbClient = igdbJeInstanz(),
	ebayFactory: (env: Env) => EbayClient = ebayJeInstanz(),
	upcFactory: () => UpcitemdbClient = () => erstelleUpcitemdbClient(),
	storeFactory: () => StoreClient = () => erstelleStoreClient(),
) {
	const app = new Hono<AppEnv>();

	// Schutz vor fremden Seiten: Access setzt sein Cookie mit SameSite=none,
	// und `liesJson` prueft den Inhaltstyp nicht - ein text/plain- oder
	// koerperloser POST von anderswo kaeme sonst angemeldet an.
	// application/json laesst `csrf` durch: Dafuer fragt der Browser erst per
	// Preflight, und den beantwortet hier niemand.
	// Ohne Origin UND ohne Sec-Fetch-Site ist es kein Browser (der sendet bei
	// fremdem POST immer Origin), sondern curl oder eine Action mit Service
	// Token - ohne Cookie gibt es nichts zu missbrauchen.
	const csrfPruefung = csrf();
	app.use("/api/*", async (c, next) => {
		if (c.req.header("origin") === undefined && c.req.header("sec-fetch-site") === undefined) return next();
		return csrfPruefung(c, next);
	});

	// Abhaengigkeiten je Anfrage bereitstellen. Route-Handler greifen ueber
	// c.var zu und sehen D1 nie direkt. Fehlt NPSSO_KEY, laufen alle Routen;
	// nur was den PSN-Zugang ver- oder entschluesselt, scheitert (src/api/psn.ts).
	app.use("/api/*", async (c, next) => {
		c.set("repos", createRepositories(c.env.DB, c.env.NPSSO_KEY));
		c.set("psn", psnFactory());
		c.set("igdb", igdbFactory(c.env));
		c.set("ebay", ebayFactory(c.env));
		c.set("upc", upcFactory());
		c.set("store", storeFactory());
		await next();
	});

	/**
	 * Health-Check. Fragt bewusst die Datenbank nicht ab: Der Endpunkt soll
	 * beantworten, ob der Worker läuft und Routing greift – nicht, ob D1
	 * erreichbar ist. Sonst verdeckt ein Datenbankproblem die Aussage über den
	 * Worker selbst.
	 */
	app.get("/api/health", (c) => c.json({ status: "ok", zeit: new Date().toISOString() }));

	app.route("/api/igdb", igdbRoutes);
	app.route("/api/unmatched", unmatchedRoutes);
	app.route("/api/feed", feedRoutes);
	app.route("/api/releases", releaseTrophaeenRoutes);
	app.route("/api/releases", releasePreiseRoutes);
	app.route("/api/zuordnung", zuordnungRoutes);
	app.route("/api/games", gameRoutes);
	app.route("/api/games", hintergrundRoutes);
	app.route("/api/releases", releaseRoutes);
	app.route("/api/releases", releaseOhneBesitzRoutes);
	app.route("/api/ohne-besitz", ohneBesitzRoutes);
	app.route("/api/plans", planRoutes);
	app.route("/api/backlog-candidates", backlogCandidateRoutes);
	app.route("/api/upcoming", upcomingRoutes);
	app.route("/api/gaps", gapRoutes);
	app.route("/api/sync", marktRoutes);
	app.route("/api/sync", storeRoutes);
	app.route("/api/imports/wishlist", importRoutes);
	app.route("/api/deviations", deviationRoutes);
	app.route("/api/events", eventRoutes);
	app.route("/api/review", reviewRoutes);
	app.route("/api/scan", scanRoutes);
	app.route("/api/stats", statsRoutes);
	app.route("/api/stats/jahre", jahreRoutes);
	app.route("/api/export", exportRoutes);
	app.route("/api/backup", backupRoutes);
	app.route("/api/betrieb", betriebRoutes);
	app.route("/api/preisalarme", preisalarmRoutes);
	app.route("/api/physical-copies", physicalCopyRoutes);
	app.route("/api/digital-entitlements", digitalEntitlementRoutes);
	// Kaeufe ohne Spiel (Stufe 18t-b) vor den uebrigen PSN-Routen.
	app.route("/api/psn", kaeufeRoutes);
	app.route("/api", psnRoutes);

	return app;
}

/**
 * Ein IGDB-Client je Worker-Instanz. Fehlen die Zugangsdaten, entsteht ein
 * Client ohne Zugang - die IGDB-Routen antworten dann mit 503, alles
 * andere laeuft weiter.
 */
function igdbJeInstanz(): (env: Env) => IgdbClient {
	let client: IgdbClient | null = null;
	return (env) => {
		if (!client) client = erstelleIgdbClient(zugangAus(env));
		return client;
	};
}

/**
 * Ein eBay-Client je Worker-Instanz - er haelt das Application-Token im
 * Speicher (9.2). Ohne Zugangsdaten entsteht ein Client ohne Zugang; nur
 * die Scan-Aufloesung antwortet dann mit 503, alles andere laeuft weiter.
 */
function ebayJeInstanz(): (env: Env) => EbayClient {
	let client: EbayClient | null = null;
	return (env) => {
		if (!client) client = erstelleEbayClient(ebayZugangAus(env));
		return client;
	};
}

/**
 * Der Cron-Einstieg (Stufe 18, Abschnitt 10.1). Wie createApp mit
 * austauschbaren Clients, damit Tests keine externe Schnittstelle rufen.
 * Ohne NPSSO_KEY faellt nur der PSN-Teil aus: Das PSN-Fenster wird
 * uebersprungen, statt jede Nacht an einer Fehlerzeile zu enden; die Wartung
 * braucht den Schluessel nicht und laeuft.
 */
export function createScheduled(
	psnFactory: () => PsnClient = () => erstellePsnClient(),
	igdbFactory: (env: Env) => IgdbClient = igdbJeInstanz(),
): ExportedHandlerScheduledHandler<Env> {
	return async (event, env) => {
		const repos = createRepositories(env.DB, env.NPSSO_KEY);
		// Welcher der beiden Eintraege gerufen hat, steht im Ereignis
		// (Stufe 18e): das PSN-Fenster oder das Wartungsfenster. Ein
		// unbekannter Ausdruck - etwa nach einer Aenderung an
		// wrangler.jsonc - macht alles, statt still die Haelfte zu lassen;
		// ohne NPSSO_KEY bleibt davon die Wartung.
		let bereich = bereichFuerAusdruck(event.cron);
		if (!env.NPSSO_KEY && bereich !== "wartung") {
			console.log("cron: PSN uebersprungen, NPSSO_KEY ist nicht gesetzt.");
			if (bereich === "psn") return;
			bereich = "wartung";
		}
		const heute = heuteIso();
		let lage: CronLage | undefined;
		try {
			// Als Erstes, vor jeder Arbeit: der Lage-Batch (Stufe 18j). Er setzt
			// die Marke "begonnen" (18g) und liest alles, was die Entscheidung
			// braucht - stirbt dieser Aufruf danach an der CPU-Grenze, meldet ihn
			// der naechste, der durchkommt.
			lage = await lageLesen(repos, bereich, heute, new Date());
			const ergebnis = await cronSchritt(repos, psnFactory(), igdbFactory(env), {
				bereich,
				heute,
				lage,
			});
			const zeile = cronLogzeile(ergebnis);
			console.log(zeile);
			// Der Cron ist der einzige Schreiber ohne Zuschauer, und Worker-Logs
			// sind nur live zu sehen. Deshalb bleibt sein Ausgang auch in der
			// Datenbank stehen (Stufe 18b) - der zweite und letzte Batch des
			// Aufrufs, mit den Zahlen fuer die Betriebswarnungen (18j).
			const am = zeitstempel();
			await repos.sync.cronAusgangVermerken(am, zeile, lage.marke, {
				verlauf: lage.verlauf,
				fakt: { bereich, wert: cronFakt(am, ergebnis) },
			});
		} catch (fehler) {
			// Ein Absturz darf nicht spurlos bleiben. Nur eigene Texte, kein
			// Fremdtext - der koennte ein Geheimnis zitieren. Scheiterte schon die
			// Lage, gibt es weder Marke noch gelesenen Verlauf: Dann liest der
			// Ausgang den Verlauf selbst.
			console.log("cron: abgebrochen");
			const am = zeitstempel();
			await repos.sync
				.cronAusgangVermerken(am, "cron: abgebrochen", lage?.marke, {
					verlauf: lage?.verlauf,
					fakt: { bereich, wert: { am, getan: "abgebrochen", meldung: true } },
				})
				.catch(() => {});
			throw fehler;
		}
	};
}

// Eine IGDB-Instanz fuer Anfragen und Cron: Sie haelt das Twitch-Token.
const igdbFactory = igdbJeInstanz();
const app = createApp(undefined, igdbFactory);

export default {
	fetch: app.fetch,
	scheduled: createScheduled(undefined, igdbFactory),
} satisfies ExportedHandler<Env>;

/** "2026-09-23 04:16" - UTC, wie alle Zeitstempel der Datenbank. */
const zeitstempel = () => new Date().toISOString().slice(0, 16).replace("T", " ");
