import { gemeinsam, type Baustein } from "./baustein";
import { CredentialsRepository } from "./credentials";
import { CronLageRepository } from "./cron-lage";
import { BetriebRepository } from "./betrieb";
import { EventRepository } from "./events";
import { ExportRepository } from "./export";
import { GamesRepository } from "./games";
import { GapsRepository } from "./gaps";
import { HintergrundRepository } from "./hintergrund";
import { IgdbRepository } from "./igdb";
import { KaeufeRepository } from "./kaeufe";
import { Kopplung } from "./kopplung";
import { MarktRepository } from "./markt";
import { OhneBesitzRepository } from "./ohne-besitz";
import { BesitzRepository } from "./besitz";
import { OwnershipRepository } from "./ownership";
import { PlanRepository } from "./plan";
import { PlattformumzugRepository } from "./plattformumzug";
import { PlayStatusRepository } from "./play-status";
import { PreiseRepository } from "./preise";
import { PreisalarmRepository } from "./preisalarm";
import { ReviewRepository } from "./review";
import { SammlungRepository } from "./sammlung";
import { ScanRepository } from "./scan";
import { StatsRepository } from "./stats";
import { StoreRepository } from "./store";
import { SyncRepository } from "./sync";
import { TrophaeenRepository } from "./trophaeen";
import { TrophiesRepository } from "./trophies";
import { WishlistImportRepository } from "./wunschliste";

/**
 * Die eine Stelle, an der D1 hereinkommt.
 *
 * Route-Handler rufen niemals env.DB.prepare() auf, sondern gehen ueber ein
 * Repository. Das haelt einen spaeteren Wechsel zu Turso, Postgres oder
 * lokalem SQLite auf src/db/ begrenzt.
 *
 * `npssoKey` darf fehlen: Dann scheitern nur die Methoden, die den PSN-Zugang
 * ver- oder entschluesseln, alles andere laeuft.
 */
export function createRepositories(db: D1Database, npssoKey: string | undefined) {
	// Das Protokoll (8.5) kommt zuerst: Jedes schreibende Repository haengt
	// seine Ereignisse in denselben Batch wie die Aenderung.
	const events = new EventRepository(db);
	const playStatus = new PlayStatusRepository(db, events);
	const plan = new PlanRepository(db, events);
	const kopplung = new Kopplung(db, plan, playStatus, events);
	const credentials = new CredentialsRepository(db, npssoKey);
	const sync = new SyncRepository(db);
	const trophaeen = new TrophaeenRepository(db);
	const games = new GamesRepository(db, events, plan);
	const igdb = new IgdbRepository(db, events);
	// Der Preisalarm (Stufe 20g) haengt in den Batches von Markt und Store.
	const preisalarm = new PreisalarmRepository(db);
	const markt = new MarktRepository(db, events, preisalarm);
	const store = new StoreRepository(db, events, preisalarm);
	const ownership = new OwnershipRepository(db, events);
	return {
		/**
		 * Bausteine mehrerer Repositories in EINEM D1-Aufruf (Stufe 18p) - fuer
		 * Schritte, die ihre Lesungen oder Schreibungen buendeln. Die Verbindung
		 * selbst verlaesst src/db/ dabei nicht.
		 */
		gemeinsam: <T extends readonly Baustein<unknown>[]>(bausteine: T) => gemeinsam(db, bausteine),
		credentials,
		sync,
		trophies: new TrophiesRepository(db),
		trophaeen,
		games,
		sammlung: new SammlungRepository(db),
		plattformumzug: new PlattformumzugRepository(db, events),
		gaps: new GapsRepository(db),
		igdb,
		// Hintergrundbild im Spieldetail (Nachtrag f2l).
		hintergrund: new HintergrundRepository(db, events),
		markt,
		store,
		// Die Lage eines Cron-Aufrufs in einem Batch (Stufe 18j) - aus den
		// Bausteinen derselben Repositories, die die Knoepfe einzeln benutzen.
		cronLage: new CronLageRepository(db, { sync, credentials, trophaeen, games, igdb }),
		// Die Fakten der Betriebswarnungen in einem Batch (Stufe 18m).
		betrieb: new BetriebRepository(db, { sync, credentials, igdb }),
		ownership,
		besitz: new BesitzRepository(db, events, plan),
		// Kaeufe ohne Spiel (Stufe 18t-b): legt seine Statements aus denen von
		// Spiel, IGDB, Besitz und Listen in EINEN Batch.
		kaeufe: new KaeufeRepository(db, events, games, igdb, ownership, plan),
		// Vermerk "Gespielt ohne Besitz" (Nachtrag f1u).
		ohneBesitz: new OhneBesitzRepository(db, events),
		plan,
		playStatus,
		kopplung,
		events,
		review: new ReviewRepository(db, playStatus, kopplung, events),
		scan: new ScanRepository(db, ownership, plan, events, igdb),
		stats: new StatsRepository(db),
		preise: new PreiseRepository(db),
		preisalarm,
		export: new ExportRepository(db),
		wishlistImport: new WishlistImportRepository(db),
	};
}

export type Repositories = ReturnType<typeof createRepositories>;
