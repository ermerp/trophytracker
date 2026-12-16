import {
	BUNDLE_HOECHSTENS,
	IGDB_FELDER,
	IGDB_FELDER_BUNDLE,
	IGDB_FELDER_PHYSISCH,
	IGDB_FELDER_STORE,
	IGDB_PLATTFORM_IDS,
	NIE_EIN_SPIEL,
	apicalypseText,
	type IgdbPhysischRoh,
	type IgdbStoreRoh,
	type IgdbSpielRoh,
} from "../domain/igdb";
import { IGDB_FELDER_BILDER, type IgdbBilderRoh } from "../domain/hintergrund";
import { Geheimnis } from "../domain/secret";

/**
 * Anbindung an IGDB (Abschnitt 7.6).
 *
 * Offizielle Schnittstelle, Zugang ueber eine Twitch-Anwendung: Client-ID
 * und Client-Secret ergeben per Client-Credentials ein App-Token, das rund
 * 60 Tage gilt. Das Token liegt hier im Closure, nicht in D1: Es rotiert
 * nicht, ist an die Client-ID gebunden und jederzeit neu erzeugbar. Ein
 * neues Isolate holt es sich einfach wieder.
 *
 * Client-Secret und Token laufen als Geheimnis. Die Antwort des
 * Token-Endpunkts wird nie protokolliert oder gespeichert.
 *
 * IGDB erlaubt vier Anfragen je Sekunde. Der Client haelt zwischen zwei
 * Anfragen mindestens ABSTAND_MS Abstand - Wartezeit zaehlt nicht als CPU.
 */

const TOKEN_URL = "https://id.twitch.tv/oauth2/token";
const API_BASIS = "https://api.igdb.com/v4";

export const ABSTAND_MS = 260;

/**
 * So lange wartet der Bundle-Abruf auf IGDB (Nachtrag f1i). Der Scanner
 * wartet mit offener Karte darauf; antwortet IGDB nicht, faellt die Karte in
 * die Suche in der Sammlung zurueck.
 */
export const BUNDLE_ZEITGRENZE_MS = 8_000;

/**
 * So lange wartet jede andere Anfrage an IGDB und an Twitch (Nachtrag
 * 20j-b). `fetch` wartet von sich aus unbegrenzt, und ein Haenger wird sonst
 * nie zu einem Fehler (CLAUDE.md). Zehn Sekunden sind ein Netz, keine
 * Erwartung: IGDB antwortet gewoehnlich in Bruchteilen einer Sekunde.
 */
export const IGDB_ZEITGRENZE_MS = 10_000;

/**
 * Hoechstens so viele Ids je Abfrage nach Id (`nachIds`, `physischNachIds`,
 * `storeNachIds`). Wer mehr uebergibt, bekommt einen Fehler statt einer
 * gekuerzten Antwort (Nachtrag 20j-b): Bis dahin kuerzten die drei Methoden
 * still auf 50, und die Concept-Route stempelte danach ALLE uebergebenen
 * Spiele als "gefragt, nichts da" - am 27.11.2026 207 Spiele, von denen
 * hoechstens 50 gefragt waren. Portionieren ist Sache des Aufrufers, der
 * weiss, was er danach stempelt.
 */
export const IGDB_IDS_JE_ANFRAGE = 50;

/**
 * Bereinigt eine Id-Liste fuer eine Abfrage nach Id - und wirft, wenn danach
 * mehr als IGDB_IDS_JE_ANFRAGE uebrig sind, statt still zu kuerzen.
 */
export function idsFuerAnfrage(ids: readonly number[]): number[] {
	const sauber = [...new Set(ids.filter((n) => Number.isInteger(n) && n > 0))];
	if (sauber.length > IGDB_IDS_JE_ANFRAGE) {
		throw new RangeError(`Hoechstens ${IGDB_IDS_JE_ANFRAGE} IGDB-Ids je Anfrage, uebergeben ${sauber.length}.`);
	}
	return sauber;
}

/** Zugangsdaten fehlen - die Anwendung laeuft ohne IGDB weiter. */
export class IgdbKonfigError extends Error {}
/** Twitch hat die Zugangsdaten abgelehnt oder das Token nicht erneuert. */
export class IgdbAuthError extends Error {}
/** Ratenlimit erreicht; der Aufrufer wiederholt spaeter. */
export class IgdbRateError extends Error {}
/** Alles andere. */
export class IgdbAbrufError extends Error {}

export type FetchFn = typeof fetch;
export type WarteFn = (ms: number) => Promise<void>;

export type IgdbZugang = { clientId: string; clientSecret: Geheimnis };

export function zugangAus(env: { IGDB_CLIENT_ID?: string; IGDB_CLIENT_SECRET?: string }): IgdbZugang | null {
	if (!env.IGDB_CLIENT_ID || !env.IGDB_CLIENT_SECRET) return null;
	return { clientId: env.IGDB_CLIENT_ID, clientSecret: new Geheimnis(env.IGDB_CLIENT_SECRET) };
}

const schlafen: WarteFn = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Wertet die Token-Antwort aus. Der Token selbst wird nur als Geheimnis
 * weitergereicht; Fehlermeldungen sind feste Texte, kein Fremdtext.
 */
async function alsToken(antwort: Response): Promise<{ token: Geheimnis; laeuftAbUm: number }> {
	if (!antwort.ok) {
		throw new IgdbAuthError(`Twitch hat die IGDB-Zugangsdaten abgelehnt (${antwort.status}).`);
	}
	const daten = (await antwort.json()) as { access_token?: string; expires_in?: number };
	if (!daten.access_token) throw new IgdbAuthError("Twitch-Antwort ohne Token.");
	// Eine Stunde Luft vor dem Ablauf, damit ein Token nicht mitten im Abgleich stirbt.
	const sekunden = Math.max(60, (daten.expires_in ?? 3600) - 3600);
	return { token: new Geheimnis(daten.access_token), laeuftAbUm: Date.now() + sekunden * 1000 };
}

export function erstelleIgdbClient(
	zugang: IgdbZugang | null,
	hole: FetchFn = fetch,
	warte: WarteFn = schlafen,
	jetzt: () => number = Date.now,
) {
	let token: { token: Geheimnis; laeuftAbUm: number } | null = null;
	let letzteAnfrage = 0;

	function zugangOderFehler(): IgdbZugang {
		if (!zugang) throw new IgdbKonfigError("IGDB-Zugangsdaten sind nicht hinterlegt.");
		return zugang;
	}

	async function tokenBesorgen(erzwingen = false): Promise<Geheimnis> {
		const z = zugangOderFehler();
		if (!erzwingen && token && token.laeuftAbUm > jetzt()) return token.token;

		const abfrage = new URLSearchParams({
			client_id: z.clientId,
			client_secret: z.clientSecret.offenlegen(),
			grant_type: "client_credentials",
		});
		let antwort: Response;
		try {
			antwort = await hole(`${TOKEN_URL}?${abfrage}`, { method: "POST", signal: AbortSignal.timeout(IGDB_ZEITGRENZE_MS) });
		} catch (fehler) {
			if (fehler instanceof Error && (fehler.name === "TimeoutError" || fehler.name === "AbortError")) {
				throw new IgdbAuthError("Twitch hat nicht rechtzeitig geantwortet.");
			}
			throw fehler;
		}
		token = await alsToken(antwort);
		return token.token;
	}

	async function bremsen(): Promise<void> {
		const seit = jetzt() - letzteAnfrage;
		if (letzteAnfrage > 0 && seit < ABSTAND_MS) await warte(ABSTAND_MS - seit);
		letzteAnfrage = jetzt();
	}

	/**
	 * Eine Apicalypse-Anfrage an /games. Bei 401 wird das Token genau einmal
	 * erneuert und die Anfrage wiederholt.
	 */
	async function abfrage<T = IgdbSpielRoh>(koerper: string, zweiterVersuch = false, zeitgrenzeMs?: number): Promise<T[]> {
		const z = zugangOderFehler();
		const t = await tokenBesorgen(zweiterVersuch);
		await bremsen();

		let antwort: Response;
		try {
			antwort = await hole(`${API_BASIS}/games`, {
				method: "POST",
				headers: {
					"Client-ID": z.clientId,
					Authorization: `Bearer ${t.offenlegen()}`,
					Accept: "application/json",
				},
				body: koerper,
				// Immer mit Zeitgrenze - fetch wartet sonst unbegrenzt. Der Bundle-Abruf
				// gibt eine kuerzere (Nachtrag f1i), alle anderen die allgemeine (20j-b).
				signal: AbortSignal.timeout(zeitgrenzeMs ?? IGDB_ZEITGRENZE_MS),
			});
		} catch (fehler) {
			if (fehler instanceof Error && (fehler.name === "TimeoutError" || fehler.name === "AbortError")) {
				throw new IgdbAbrufError("IGDB hat nicht rechtzeitig geantwortet.");
			}
			throw fehler;
		}

		if (antwort.status === 401 && !zweiterVersuch) return abfrage<T>(koerper, true, zeitgrenzeMs);
		if (antwort.status === 401) throw new IgdbAuthError("IGDB hat das Token abgelehnt.");
		if (antwort.status === 429) throw new IgdbRateError("IGDB-Ratenlimit erreicht.");
		if (!antwort.ok) throw new IgdbAbrufError(`IGDB antwortete mit ${antwort.status}.`);

		const daten: unknown = await antwort.json();
		if (!Array.isArray(daten)) throw new IgdbAbrufError("IGDB-Antwort hat eine unerwartete Form.");
		return daten as T[];
	}

	const filter = `platforms = (${IGDB_PLATTFORM_IDS.join(",")}) & game_type != (${NIE_EIN_SPIEL.join(",")})`;

	return {
		/** Sind Zugangsdaten hinterlegt? Fuer die Anzeige, nie die Werte. */
		konfiguriert(): boolean {
			return zugang !== null;
		},

		/**
		 * Volltextsuche. Mods, Forks und Updates fallen schon hier heraus
		 * (siehe NIE_EIN_SPIEL), ebenso alles ohne PlayStation-Plattform -
		 * jede Suche, auch die Rueckfaelle (Entscheidung des Nutzers vom
		 * 16.09.2026: Eintraege ohne Plattformangabe sind keine Treffer).
		 *
		 * 30 Treffer statt 10: Bei DLC-reichen Titeln steht das Hauptspiel
		 * sonst gar nicht im Ergebnis (Batman: Arkham Knight an Position 13,
		 * For Honor an 23). Die Reihenfolge stellt ordneKandidaten her.
		 */
		async suche(begriff: string, optionen: { limit?: number } = {}): Promise<IgdbSpielRoh[]> {
			const text = apicalypseText(begriff);
			if (text === "") return [];
			return abfrage(`search "${text}"; fields ${IGDB_FELDER}; where ${filter}; limit ${optionen.limit ?? 30};`);
		},

		/**
		 * Exakter Name, Gross-/Kleinschreibung egal. IGDBs Volltextsuche
		 * uebergeht "THE FINALS" (liefert Final Fantasy) - die exakte Abfrage
		 * findet es. Ergaenzt die Volltextsuche, wenn kein Kandidat den
		 * Schluessel trifft.
		 */
		async nameExakt(text: string, limit = 10): Promise<IgdbSpielRoh[]> {
			const sauber = apicalypseText(text).replace(/\*/g, "");
			if (sauber === "") return [];
			return abfrage(`fields ${IGDB_FELDER}; where name ~ "${sauber}" & ${filter}; limit ${limit};`);
		},

		/**
		 * Teilstringsuche ueber den Namen - ein anderer Weg als die
		 * Volltextsuche und der einzige, der "That's You!" oder "We Were Here
		 * Too" findet. Nur als Rueckfall, weil sie kein Ranking kennt.
		 */
		async nameEnthaelt(text: string, limit = 30): Promise<IgdbSpielRoh[]> {
			const sauber = apicalypseText(text).replace(/\*/g, "");
			if (sauber === "") return [];
			return abfrage(`fields ${IGDB_FELDER}; where name ~ *"${sauber}"* & ${filter}; limit ${limit};`);
		},

		/**
		 * Alle Wortteile im Slug (Nachtrag f1b) - der Rueckfall der getippten
		 * Suche, wenn kein Titel genau passt. Alphabetisch, damit das Hauptspiel
		 * vor seinen Editionen steht ("Marvel's Wolverine" vor "Marvel's
		 * Wolverine: Digital Deluxe Edition"). Dieselben Plattformen wie jede Suche.
		 */
		async slugWoerter(woerter: readonly string[], limit = 30): Promise<IgdbSpielRoh[]> {
			const sauber = woerter.filter((w) => /^[a-z0-9]+$/.test(w)).slice(0, 6);
			if (sauber.length === 0) return [];
			const bedingung = sauber.map((w) => `slug ~ *"${w}"*`).join(" & ");
			return abfrage(`fields ${IGDB_FELDER}; where ${bedingung} & ${filter}; sort name asc; limit ${limit};`);
		},

		/**
		 * Die Spiele eines Bundles (Nachtrag f1i): `where bundles = (id)` mit
		 * demselben Plattformfilter wie jede Suche - eine Anfrage, mit
		 * Zeitgrenze, weil der Scanner mit offener Karte darauf wartet.
		 */
		async bundleInhalt(bundleId: number): Promise<IgdbSpielRoh[]> {
			if (!Number.isInteger(bundleId) || bundleId <= 0) return [];
			return abfrage(
				`fields ${IGDB_FELDER_BUNDLE}; where bundles = (${bundleId}) & ${filter}; limit ${BUNDLE_HOECHSTENS};`,
				false,
				BUNDLE_ZEITGRENZE_MS,
			);
		},

		/** Bis zu IGDB_IDS_JE_ANFRAGE Spiele nach ID - eine Anfrage fuer das Auffrischen. Mehr wirft. */
		async nachIds(ids: readonly number[]): Promise<IgdbSpielRoh[]> {
			const sauber = idsFuerAnfrage(ids);
			if (sauber.length === 0) return [];
			return abfrage(`fields ${IGDB_FELDER}; where id = (${sauber.join(",")}); limit ${sauber.length};`);
		},

		/**
		 * Haendlereintraege (external_games) fuer bis zu IGDB_IDS_JE_ANFRAGE Spiele nach ID (mehr wirft) -
		 * eine Anfrage fuer die Disc-Fassung (7.6, Stufe 14). Ohne
		 * Plattformfilter: Die Spiele sind bereits verknuepft und geprueft.
		 */
		async physischNachIds(ids: readonly number[]): Promise<IgdbPhysischRoh[]> {
			const sauber = idsFuerAnfrage(ids);
			if (sauber.length === 0) return [];
			return abfrage<IgdbPhysischRoh>(
				`fields ${IGDB_FELDER_PHYSISCH}; where id = (${sauber.join(",")}); limit ${sauber.length};`,
			);
		},

		/**
		 * Die Store-Eintraege (external_games) fuer bis zu IGDB_IDS_JE_ANFRAGE Spiele (mehr wirft) - eine
		 * Anfrage fuer die Concept-Ids (7.4, Stufe 21). Eigene Feldliste aus
		 * demselben Grund wie bei der Disc-Fassung: Die Suche soll die
		 * Haendlerliste nicht bei jedem Treffer mitschleppen.
		 */
		async storeNachIds(ids: readonly number[]): Promise<IgdbStoreRoh[]> {
			const sauber = idsFuerAnfrage(ids);
			if (sauber.length === 0) return [];
			return abfrage<IgdbStoreRoh>(
				`fields ${IGDB_FELDER_STORE}; where id = (${sauber.join(",")}); limit ${sauber.length};`,
			);
		},

		/**
		 * Artworks und Screenshots EINES Spiels (Nachtrag f2l) - eine Anfrage,
		 * gemessen rund 0,5 s. null, wenn IGDB den Eintrag nicht (mehr) kennt.
		 */
		async bilder(id: number): Promise<IgdbBilderRoh | null> {
			const [sauber] = idsFuerAnfrage([id]);
			if (sauber === undefined) return null;
			return (await abfrage<IgdbBilderRoh>(`fields ${IGDB_FELDER_BILDER}; where id = ${sauber}; limit 1;`))[0] ?? null;
		},
	};
}

export type IgdbClient = ReturnType<typeof erstelleIgdbClient>;
