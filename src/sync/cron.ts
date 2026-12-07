import type { Repositories } from "../db";
import type { CronLage } from "../db/cron-lage";
import type { CronFakt, SyncLauf } from "../db/sync";
import { CRON_PSN, CRON_WARTUNG, cronFenster } from "../domain/cron-fenster";
import { heuteIso } from "../domain/igdb";
import type { IgdbClient } from "../igdb/client";
import type { PsnClient } from "../psn/client";
import {
	AUFFRISCHEN_JE_AUFRUF,
	igdbAuffrischSchritt,
	igdbPhysischSchritt,
	meldungFuer,
	type AuffrischErgebnis,
	type PhysischErgebnis,
} from "./igdb";
import {
	besitzSchritt,
	spielzeitSchritt,
	spielzeitZuordnenSchritt,
	zeitpunkt,
	type BesitzAnlass,
	type BesitzErgebnis,
	type SpielzeitErgebnis,
	type SpielzeitLauf,
	type ZuordnungErgebnis,
} from "./besitz";
import { FEHLVERSUCHE_HOECHSTENS, psnSitzung, syncSchritt, type Anmeldung, type AnmeldungMelder, type SyncErgebnis } from "./run";
import type { ZugangsZeile } from "../db/credentials";
import {
	eineListe,
	jahreSchritt,
	jahreStandAus,
	levelSchritt,
	levelStandAus,
	SCHLUESSEL_JAHRE,
	SCHLUESSEL_LEVEL,
	type ListenErgebnis,
} from "./trophaeen";

/**
 * Die naechtliche Automatik (Stufe 18, Abschnitt 10.1).
 *
 * Auf dem Free Tier gilt fuer einen Cron-Aufruf dieselbe 10-ms-CPU-Grenze wie
 * fuer eine Anfrage - ein Aufruf tut deshalb genau EINE schwere Arbeit, der
 * Fortschritt liegt in der Datenbank, der naechste Aufruf macht weiter.
 *
 * Seit Stufe 18e sind es ZWEI Cron-Eintraege (wrangler.jsonc), und der
 * Bereich sagt, welcher gerufen hat:
 *
 * - `psn` (alle fuenf Minuten 00:00-02:59 UTC, 36 Aufrufe): Haenger
 *   aufraeumen, Sync-Schritt, Spielzeit, Kaufliste. Alles, was Sony anfasst,
 *   und damit alles, was viele Aufrufe braucht.
 * - `wartung` (alle fuenf Minuten 03:00-04:59 UTC, 24 Aufrufe; seit 18r
 *   vorgezogen, vorher 06:00-08:59 mit 36): erschienene
 *   Titel freigeben, Trophaeen je Jahr, Spielzeit lokal zuordnen (18o-b),
 *   alte Rohantworten, IGDB-Auffrischen, Disc-Fassungen. Nichts davon fasst
 *   PSN an.
 *
 * Der Grund ist gemessen: Eine Nacht mit Kaufliste braucht elf Aufrufe fuer
 * den Sync, zwei fuer die Spielzeit, fuenfzehn fuer die Kaufliste und - nach
 * einem IGDB-Rueckstand - acht fuers Auffrischen; das sind 37 von 36
 * (Rechnung vom 24.09.2026, 10.1). Die Aufteilung nach "fasst PSN an oder
 * nicht" ist der Schnitt, an dem beide Haelften bequem passen, und sie trennt
 * zwei Lastspitzen, die nichts miteinander zu tun haben. Der Free Tier
 * erlaubt fuenf Eintraege je Konto; wir nutzen zwei.
 *
 * Es sind dieselben Pfade wie auf Knopfdruck. Deshalb protokolliert der Cron
 * ohne eigenes Zutun mit Quelle 'sync' beziehungsweise 'igdb' (8.5).
 */

/** Welcher Cron-Eintrag ruft - `alles` ist der Rueckfall und die Testbarkeit. */
export type CronBereich = "psn" | "wartung" | "alles";

// Die Ausdruecke und `cronFenster` stehen seit 18r in src/domain/cron-fenster.ts,
// damit die Betriebsurteile (src/domain/betrieb.ts) das Fensterende daraus
// ableiten koennen, ohne den Worker-Teil zu importieren. Hier nur durchgereicht.
export { CRON_PSN, CRON_WARTUNG, cronFenster };

/**
 * Bereich zu einem Cron-Ausdruck. Ein unbekannter Ausdruck bekommt `alles`:
 * Lieber ein Aufruf, der zu viel tut, als eine Haelfte der Automatik, die
 * nach einer Konfigurationsaenderung still ausfaellt.
 */
export function bereichFuerAusdruck(ausdruck: string | undefined): CronBereich {
	if (ausdruck === CRON_PSN) return "psn";
	if (ausdruck === CRON_WARTUNG) return "wartung";
	return "alles";
}

/**
 * Nach so vielen Stunden ohne Fortschritt gilt ein Lauf als haengengeblieben
 * - die Laenge des PSN-Fensters; die Wartung ist kuerzer. Ein juengerer Lauf, etwa ein am Abend vom
 * Nutzer abgebrochener, wird fortgesetzt statt verworfen.
 */
export const HAENGT_NACH_STUNDEN = 3;

/** Frist fuer das automatische Auffrischen der IGDB-Metadaten. */
export const AUFFRISCH_FRIST_TAGE = 7;

/**
 * Obergrenze des Auffrischens je Nacht (Stufe 18n, Vorgabe des Nutzers vom
 * 24.10.2026): ein Aufruf zu AUFFRISCHEN_JE_AUFRUF je angefangene 200
 * verknuepfte Spiele. Das ist Spiele / 7 Tage plus 75 % Puffer, auf ganze
 * Aufrufe aufgerundet - und garantiert bei jeder Bestandsgroesse, dass ein
 * voller Stau (alle Stempel vom selben Tag) nach hoechstens vier Naechten
 * abgebaut ist (simuliert am 24.10.2026). Ohne Grenze frischte eine Nacht je
 * Woche alles auf einmal auf: am 20.10.2026 neun Aufrufe zu 20-54 ms.
 */
export const AUFFRISCH_SPIELE_JE_NACHTAUFRUF = 200;

/** Wie viele Auffrisch-Aufrufe eine Nacht mit so vielen verknuepften Spielen hat. */
export function auffrischGrenze(spiele: number): number {
	return Math.ceil(spiele / AUFFRISCH_SPIELE_JE_NACHTAUFRUF);
}

/** Der Zaehler der Nacht in app_setting (Stufe 18n), geschrieben von `auffrischAufrufZaehlen`. */
export const SCHLUESSEL_AUFFRISCHEN = "igdb_auffrischen_nacht";
export type AuffrischNacht = { datum: string; aufrufe: number; spiele: number };

/** Der gespeicherte Zaehler, gelesen; unlesbar zaehlt wie keiner. */
export function auffrischNachtAus(stand: string | null): AuffrischNacht | null {
	if (!stand) return null;
	try {
		const roh = JSON.parse(stand) as Partial<AuffrischNacht>;
		if (typeof roh.datum !== "string" || typeof roh.aufrufe !== "number" || typeof roh.spiele !== "number") return null;
		return { datum: roh.datum, aufrufe: roh.aufrufe, spiele: roh.spiele };
	} catch {
		return null;
	}
}

/**
 * Ist die Grenze dieser Nacht erreicht? `null` heisst "nein": Ein Zaehler von
 * gestern oder keiner laesst den ersten Aufruf zu, der dann zaehlt.
 */
export function auffrischenGekappt(stand: string | null, heute: string): { aufrufe: number; grenze: number } | null {
	const nacht = auffrischNachtAus(stand);
	if (!nacht || nacht.datum !== heute) return null;
	const grenze = auffrischGrenze(nacht.spiele);
	return nacht.aufrufe >= grenze ? { aufrufe: nacht.aufrufe, grenze } : null;
}

/**
 * Wie oft die beiden PSN-Zusatzabrufe laufen (7.7, Stufe 18c).
 *
 * Spielzeit taeglich: Sie aendert sich, sobald gespielt wird - geholt wird
 * seit Stufe 18o nur die Spitze, ein Aufruf. Besitz woechentlich: Der PS+-Katalog wechselt monatlich, und
 * die ganze Kaufliste sind rund 15 Aufrufe - ein eigener Monatsplan waere
 * mehr Verwaltung als Gewinn und traefe den Wechsel trotzdem nur zufaellig
 * (Entscheidung des Nutzers vom 22.09.2026).
 */
export const BESITZ_FRIST_TAGE = 7;

/**
 * Wie viele Sync-Laeufe ihre Rohantworten behalten (Stufe 18d).
 *
 * Drei: Der Zweck der Rohablage ist eine Normalisierung, die sich ohne
 * PSN-Zugriff wiederholen laesst (Abschnitt 7.1) - dafuer reicht der letzte
 * Lauf, drei geben Luft, falls die letzte Nacht selbst der Fehler war.
 */
export const ROHANTWORTEN_LAEUFE = 3;

/** Schluessel des Blaetterungs-Fortschritts in app_setting. */
const SCHLUESSEL_SPIELZEIT = "psn_spielzeit_stand";
/** Was ueber die Naechte hinweg bleibt (Stufe 18o) - `SpielzeitRunde` als JSON. */
const SCHLUESSEL_SPIELZEIT_RUNDE = "psn_spielzeit_runde";
export const SCHLUESSEL_BESITZ = "psn_besitz_stand";
/** Stand der lokalen Spielzeit-Zuordnung (Nachtrag 18o-b) - `ZuordnungStand` als JSON. */
export const SCHLUESSEL_SPIELZEIT_ZUORDNUNG = "psn_spielzeit_zuordnung";

export type CronErgebnis = {
	getan:
		| "sync"
		| "spielzeit"
		| "besitz"
		| "trophaeen"
		| "level"
		| "jahre"
		| "spielzeit_zuordnen"
		| "igdb_auffrischen"
		| "igdb_physisch"
		| "nichts";
	/** angekuendigt -> erschienen (8.4), in jedem Aufruf. */
	erschienen: number;
	/** Laeufe, die als haengengeblieben auf 'fehler' gesetzt wurden. */
	abgebrochen: number;
	/** Geloeschte Rohantworten alter Laeufe (Stufe 18d). */
	geloescht?: number;
	/** Gescheiterter Schritt ausserhalb des Syncs - fester Text, nie Fremdtext. */
	meldung?: string;
	/** Welcher Bereich lief (Stufe 18e) - steht in der Verlaufszeile. */
	bereich?: CronBereich;
	/** Nur wenn dieser Aufruf sich bei Sony angemeldet hat (Nachtrag 18q-c). */
	anmeldung?: Anmeldung;
	sync?: SyncErgebnis;
	spielzeit?: SpielzeitErgebnis;
	besitz?: BesitzErgebnis;
	trophaeen?: ListenErgebnis;
	level?: number;
	jahre?: number;
	/** Lokale Spielzeit-Zuordnung (Nachtrag 18o-b). */
	zuordnung?: ZuordnungErgebnis;
	auffrischen?: AuffrischErgebnis;
	/** Auffrischen waere faellig, aber die Grenze der Nacht ist erreicht (Stufe 18n). */
	auffrischenGekappt?: { aufrufe: number; grenze: number };
	physisch?: PhysischErgebnis;
};

/** Was ein Schritt der Kette tun koennte - in der Reihenfolge von 10.1. */
export type CronKandidat =
	| "sync"
	| "sync_starten"
	| "spielzeit"
	| "besitz"
	| "trophaeen"
	| "level"
	| "jahre"
	| "spielzeit_zuordnen"
	| "igdb_auffrischen"
	| "igdb_physisch";

/** Die Schluessel aus app_setting, die die Entscheidung braucht. */
export const CRON_STAENDE = [
	SCHLUESSEL_SPIELZEIT,
	SCHLUESSEL_SPIELZEIT_RUNDE,
	SCHLUESSEL_BESITZ,
	SCHLUESSEL_LEVEL,
	SCHLUESSEL_JAHRE,
	SCHLUESSEL_AUFFRISCHEN,
	SCHLUESSEL_SPIELZEIT_ZUORDNUNG,
] as const;

/**
 * Welche Schritte faellig sind, in der Reihenfolge, in der sie versucht
 * werden (Stufe 18j). Rein, ohne D1: Alles, was die Entscheidung braucht,
 * steht in der Lage, die der eine Lese-Batch geholt hat.
 *
 * Eine Liste statt eines Schritts, weil ein faelliger Schritt trotzdem leer
 * ausgehen kann - das Level, wenn PSN keines nennt; die Jahre, wenn es keine
 * Trophaeen gibt. Dann versucht
 * `cronSchritt` den naechsten, genau wie bis 18j die Kette der `if`s.
 */
export function entscheide(
	lage: CronLage,
	k: { heute: string; igdbKonfiguriert: boolean },
): CronKandidat[] {
	const raus: CronKandidat[] = [];
	const stand = (s: string) => lage.einstellungen.get(s) ?? null;
	if (lage.psn) {
		const { laufend, heutige, zugang, naechsteListe } = lage.psn;
		// 2. Ein laufender Lauf wird fortgesetzt - und sonst nichts.
		if (laufend) return ["sync"];
		const mitZugang = zugang.eingerichtet && zugang.status !== "abgelaufen";
		// 3. Ein Cron-Versuch je Nacht (Entscheidung des Nutzers vom 19.09.2026).
		if (mitZugang && syncFaellig(heutige)) return ["sync_starten"];
		if (mitZugang) {
			if (spielzeitFaellig(stand(SCHLUESSEL_SPIELZEIT), k.heute)) raus.push("spielzeit");
			// Die Kaufliste auch dann, wenn der Sync eine neue Liste ohne Release
			// gebracht hat (Stufe 18t). Erst hier, nach den beiden Ausgaengen
			// oben: Bis der Sync der Nacht fertig ist, kommt die Kette gar nicht
			// bis zu dieser Zeile, und die Listen sind dann die von heute.
			if (besitzAnlass(besitzStandAus(stand(SCHLUESSEL_BESITZ)), k.heute, lage.psn.ohneRelease) !== null)
				raus.push("besitz");
			if (naechsteListe) raus.push("trophaeen");
			if (levelStandAus(stand(SCHLUESSEL_LEVEL))?.standAm !== k.heute) raus.push("level");
		}
	}
	if (lage.wartung) {
		const { zumAuffrischen, zurDisc, neuestesRelease } = lage.wartung;
		if (jahreStandAus(stand(SCHLUESSEL_JAHRE))?.standAm !== k.heute) raus.push("jahre");
		// 10b. Nach den Jahren, vor IGDB (Nachtrag 18o-b): einmal je neuem
		//      Release ein Aufruf - wie die Jahre vor dem, was das Fenster fuellt.
		if (
			zuordnungFaellig(
				zuordnungStandAus(stand(SCHLUESSEL_SPIELZEIT_ZUORDNUNG)),
				spielzeitRundeAus(stand(SCHLUESSEL_SPIELZEIT_RUNDE)),
				neuestesRelease,
				k.heute,
			)
		)
			raus.push("spielzeit_zuordnen");
		if (k.igdbKonfiguriert && zumAuffrischen.length > 0 && !auffrischenGekappt(stand(SCHLUESSEL_AUFFRISCHEN), k.heute))
			raus.push("igdb_auffrischen");
		if (k.igdbKonfiguriert && zurDisc.length > 0) raus.push("igdb_physisch");
	}
	return raus;
}

/** Die Lage fuer einen Aufruf lesen - ein D1-Aufruf, mit Marke nur vom Einstieg. */
export function lageLesen(
	repos: Repositories,
	bereich: CronBereich,
	heute: string,
	marke?: Date,
): Promise<CronLage> {
	return repos.cronLage.lesen({
		bereich,
		heute,
		marke,
		schluessel: CRON_STAENDE,
		haengtNachStunden: HAENGT_NACH_STUNDEN,
		rohantwortenLaeufe: ROHANTWORTEN_LAEUFE,
		igdbJeAufruf: AUFFRISCHEN_JE_AUFRUF,
		auffrischFristTage: AUFFRISCH_FRIST_TAGE,
	});
}

/**
 * Ein Aufruf der Automatik. `heute` ist das UTC-Datum (YYYY-MM-DD) und nur
 * fuer Tests ueberschreibbar; `bereich` sagt, welcher Cron-Eintrag ruft.
 *
 * `lage` liest der Einstieg samt Marke (Stufe 18j); fehlt sie, liest der
 * Schritt sie selbst, ohne Marke - so rufen ihn die Tests.
 */
export async function cronSchritt(
	repos: Repositories,
	psn: PsnClient,
	igdb: IgdbClient,
	optionen: { heute?: string; bereich?: CronBereich; lage?: CronLage } = {},
): Promise<CronErgebnis> {
	// Die Anmeldung kommt HIER ans Ergebnis, an einer Stelle: Jeder Ausgang der
	// Kette erbt sie, auch der nach einem Schritt, der seinen Fehler selbst
	// faengt oder leer ausgeht (Nachtrag 18q-c).
	const gemeldet: Pick<CronErgebnis, "anmeldung"> = {};
	const ergebnis = await cronArbeit(repos, psn, igdb, optionen, (anmeldung) => {
		gemeldet.anmeldung = anmeldung;
	});
	return { ...ergebnis, ...gemeldet };
}

async function cronArbeit(
	repos: Repositories,
	psn: PsnClient,
	igdb: IgdbClient,
	optionen: { heute?: string; bereich?: CronBereich; lage?: CronLage },
	melder: AnmeldungMelder,
): Promise<CronErgebnis> {
	const heute = optionen.heute ?? heuteIso();
	const bereich = optionen.bereich ?? "alles";
	const lage = optionen.lage ?? (await lageLesen(repos, bereich, heute));
	// Die Daueraufgaben sind im Lage-Batch schon geschehen: Haenger im
	// PSN-Fenster, Freigabe und Aufraeumen in der Wartung. Sie stehen an der
	// Zeile JEDES Aufrufs, wenn sie etwas getan haben (geloescht= seit 18j,
	// Entscheidung des Nutzers vom 17.10.2026) - Aufraeumen ist kein eigener
	// Schritt mehr.
	const stand = (s: string) => lage.einstellungen.get(s) ?? null;
	// Die Zugangszeile hat der Lage-Batch schon gelesen (Nachtrag 18q); fehlt
	// sie (Lage ohne PSN-Bereich), liest die Sitzung selbst.
	const zeile = lage.psn?.zugangsdaten;
	// Ein Schritt, der ruht, sagt warum (CLAUDE.md): Faellig, aber die Grenze
	// der Nacht ist erreicht, steht an der Zeile jedes weiteren Aufrufs.
	const gekappt =
		igdb.konfiguriert() && (lage.wartung?.zumAuffrischen.length ?? 0) > 0
			? auffrischenGekappt(stand(SCHLUESSEL_AUFFRISCHEN), heute)
			: null;
	const basis: Pick<CronErgebnis, "erschienen" | "abgebrochen" | "bereich" | "geloescht" | "auffrischenGekappt"> = {
		erschienen: lage.wartung?.erschienen ?? 0,
		abgebrochen: lage.psn?.abgebrochen ?? 0,
		bereich,
		...(lage.wartung?.geloescht ? { geloescht: lage.wartung.geloescht } : {}),
		...(gekappt ? { auffrischenGekappt: gekappt } : {}),
	};

	for (const kandidat of entscheide(lage, {
		heute,
		igdbKonfiguriert: igdb.konfiguriert(),
	})) {
		switch (kandidat) {
			case "sync":
				return { ...basis, getan: "sync", sync: await syncSchritt(repos, psn, { zeile, melder, laufend: lage.psn?.laufend }) };
			case "sync_starten":
				return { ...basis, getan: "sync", sync: await syncSchritt(repos, psn, { ausloeser: "cron", zeile, melder, laufend: lage.psn?.laufend }) };

			// 4.-7. Spielzeit, Kaufliste, Einzeltrophaeen, Level (7.7). Erst nach
			//       dem Sync: Die Zuordnung laeuft ueber die Titel der Sammlung.
			//       Ein abgelaufener Zugang oder ein PSN-Ausfall darf die Nacht
			//       nicht beenden - die Wartung laeuft in ihrem Fenster weiter.
			case "spielzeit":
			case "besitz":
			case "trophaeen":
			case "level": {
				try {
					if (kandidat === "spielzeit") {
						const spielzeit = await spielzeitLauf(repos, psn, heute, {
							stand: stand(SCHLUESSEL_SPIELZEIT),
							runde: spielzeitRundeAus(stand(SCHLUESSEL_SPIELZEIT_RUNDE)),
							neuestesRelease: lage.psn?.neuestesRelease ?? 0,
							zeile,
							melder,
						});
						if (spielzeit) return { ...basis, getan: "spielzeit", spielzeit };
					} else if (kandidat === "besitz") {
						const besitz = await besitzLauf(repos, psn, heute, {
							gespeichert: besitzStandAus(stand(SCHLUESSEL_BESITZ)),
							ohneRelease: lage.psn?.ohneRelease,
							zeile,
							melder,
						});
						if (besitz) return { ...basis, getan: "besitz", besitz };
					} else if (kandidat === "trophaeen") {
						// Ganz hinten in der PSN-Kette, weil der Portionsknopf der
						// Hauptweg ist: das Netz fuer den Fall, dass niemand drueckt
						// (Stufe 19b). Dieselbe Auswahl wie der Knopf.
						const liste = lage.psn?.naechsteListe;
						if (liste) {
							const sitzung = psnSitzung(repos, psn, zeile, melder);
							const trophaeen = await eineListe(repos, sitzung.psn, await sitzung.token(), liste);
							await zugangGeglueckt(repos);
							return { ...basis, getan: "trophaeen", trophaeen };
						}
					} else {
						// Die Sitzung holt der Schritt erst, wenn das Level faellig
						// ist (Stufe 18i) - vorher erneuerte jeder Leerlauf das Token.
						const sitzung = psnSitzung(repos, psn, zeile, melder);
						const level = await levelSchritt(repos, sitzung.psn, sitzung.token, heute, levelStandAus(stand(SCHLUESSEL_LEVEL)));
						if (level) return { ...basis, getan: "level", level: level.level };
					}
				} catch (fehler) {
					return { ...basis, getan: "nichts", meldung: "Der PSN-Abruf ist fehlgeschlagen." };
				}
				break;
			}

			// 9. Trophaeen je Jahr ZUERST in der Wartung (Stufe 18g): Was einmal
			//    am Tag mit einem Aufruf erledigt ist, steht vor dem, was das
			//    Fenster fuellen kann. Vom 11. bis 16.10.2026 fuellte der
			//    Marktschritt das Fenster, und die Jahre liefen keinen Tag.
			case "jahre": {
				const jahre = await jahreSchritt(repos, heute, jahreStandAus(stand(SCHLUESSEL_JAHRE)));
				if (jahre) return { ...basis, getan: "jahre", jahre: jahre.jahre.length };
				break;
			}

			// 10b. Spielzeit lokal zuordnen (Nachtrag 18o-b). Zaehlt immer als
			//      getan, auch ohne Treffer: Der Schritt hat dann gelesen und
			//      seinen Stand geschrieben (zwei bis drei D1-Aufrufe), und IGDB
			//      im selben Aufruf waeren zwei Arbeiten in einem (10.1). Er
			//      laeuft nur einmal je neuem Release - der Aufruf fehlt dem
			//      Fenster nicht.
			case "spielzeit_zuordnen": {
				const zuordnung = await spielzeitZuordnenLauf(repos, heute, {
					gespeichert: zuordnungStandAus(stand(SCHLUESSEL_SPIELZEIT_ZUORDNUNG)),
					runde: spielzeitRundeAus(stand(SCHLUESSEL_SPIELZEIT_RUNDE)),
					neuestesRelease: lage.wartung?.neuestesRelease ?? 0,
				});
				return { ...basis, getan: "spielzeit_zuordnen", zuordnung };
			}

			// 10./11. IGDB nur mit Zugang, in try/catch: Eine Ausnahme riss
			//         bis 18b den ganzen Aufruf.
			case "igdb_auffrischen":
			case "igdb_physisch": {
				try {
					if (kandidat === "igdb_auffrischen") {
						// Gezaehlt wird vor der Arbeit (Stufe 18n): Was die Laufzeit
						// abbricht, soll die Grenze trotzdem verbrauchen.
						await repos.igdb.auffrischAufrufZaehlen(SCHLUESSEL_AUFFRISCHEN, heute);
						const auffrischen = await igdbAuffrischSchritt(
							repos,
							igdb,
							AUFFRISCHEN_JE_AUFRUF,
							AUFFRISCH_FRIST_TAGE,
							lage.wartung?.zumAuffrischen,
						);
						if (auffrischen.angefragt > 0) return { ...basis, getan: "igdb_auffrischen", auffrischen };
					} else {
						const physisch = await igdbPhysischSchritt(repos, igdb, AUFFRISCHEN_JE_AUFRUF, lage.wartung?.zurDisc);
						if (physisch.angefragt > 0) return { ...basis, getan: "igdb_physisch", physisch };
					}
				} catch (fehler) {
					return { ...basis, getan: "nichts", meldung: meldungFuer(fehler) };
				}
				break;
			}
		}
	}

	return { ...basis, getan: "nichts" };
}

/**
 * Ohne einen dieser Gruende laeuft seit Stufe 18o nur die Spitze. Die Frist ist
 * das Netz fuer das, was keine Pruefung sieht: eine Korrektur durch Sony, ein
 * umbenanntes Spiel.
 */
export const VOLLLAUF_FRIST_TAGE = 30;

/** Was eine Nacht der naechsten hinterlaesst (Stufe 18o). */
export type SpielzeitRunde = {
	/** Tag des letzten vollstaendigen Volllaufs. */
	vollAm: string;
	/**
	 * Die hoechste Release-Id zu dem Zeitpunkt. Seit Nachtrag 18o-b steuert
	 * sie keinen Volllauf mehr; sie wird weiter geschrieben, damit
	 * `spielzeitRundeAus` alte und neue Staende gleich liest, und dient der
	 * lokalen Zuordnung als Startwert, solange deren eigener Stand fehlt.
	 */
	release: number;
	/** Letzte Nacht, die fertig wurde - bis dahin reicht die Spitze zurueck. */
	spitzeAm: string;
};

export function spielzeitRundeAus(wert: string | null): SpielzeitRunde | null {
	if (!wert) return null;
	try {
		const r = JSON.parse(wert) as Partial<SpielzeitRunde>;
		return typeof r.vollAm === "string" && typeof r.release === "number" && typeof r.spitzeAm === "string"
			? { vollAm: r.vollAm, release: r.release, spitzeAm: r.spitzeAm }
			: null;
	} catch {
		return null;
	}
}

/**
 * Braucht diese Nacht einen Volllauf? `null` heisst: nur die Spitze.
 *
 * "frist": auch ohne Runde, also in der ersten Nacht. Der zweite Anlass,
 * "sortierung", entsteht erst beim Holen (`spielzeitSchritt`).
 *
 * **Ein neues Release ist seit Nachtrag 18o-b kein Anlass mehr.** Es kann
 * nur einem Titel ohne Zuordnung ein Ziel geben, und dafuer braucht es Sony
 * nicht: Name und Plattform stehen in `psn_played_title`, die Wartung ordnet
 * lokal zu (`spielzeitZuordnenLauf`). Der Volllauf "neu" lief bis dahin in 3
 * von 7 Naechten und war mit 12-35 ms der teuerste Cron-Aufruf (04.12.2026).
 */
export function spielzeitAnlass(runde: SpielzeitRunde | null, heute: string): "frist" | null {
	if (!runde || tageSeit(runde.vollAm, heute) >= VOLLLAUF_FRIST_TAGE) return "frist";
	return null;
}

/** Der Spielzeit-Stand "datum:offset[:versuche[:lauf]]", gelesen. */
function spielzeitStand(
	stand: string | null,
	heute: string,
): { offset: number; bisher: number; faellig: boolean; lauf: SpielzeitLauf | null } {
	const [tag, offsetRoh, versucheRoh, laufRoh] = (stand ?? "").split(":");
	const vonHeute = tag === heute;
	const offset = vonHeute ? Number(offsetRoh) : 0;
	const bisher = vonHeute ? Number(versucheRoh ?? 0) || 0 : 0;
	// Mitten im Lauf ohne Angabe: ein Stand von vor 18o, also ein Volllauf.
	const lauf = !vonHeute ? null : ((laufRoh as SpielzeitLauf | undefined) ?? (offset > 0 ? "frist" : null));
	return { offset, bisher, faellig: !(vonHeute && offset < 0), lauf };
}

const spielzeitFaellig = (stand: string | null, heute: string) => spielzeitStand(stand, heute).faellig;

/**
 * Eine Seite Spielzeit, wenn heute noch nicht alles geholt wurde.
 *
 * Der Stand steht als "datum:offset[:versuche[:lauf]]" in app_setting: Ein
 * neuer Tag beginnt bei 0, ein abgeschlossener Tag traegt offset -1 und laesst
 * den Schritt ruhen. Damit macht jeder Aufruf genau eine Seite - dieselbe
 * Blaetterung wie beim Trophaeen-Sync (Abschnitt 2). Das dritte Feld fehlt in
 * alten Werten und zaehlt dann als 0. Das vierte haelt fest, ob die Nacht
 * Spitze oder Volllauf ist: Entschieden wird beim ersten Aufruf des Tages.
 *
 * **Seit Stufe 18o holt eine Nacht nur die Spitze** (`spielzeitAnlass`). Kommt
 * sie unsortiert, wird die Seite trotzdem geschrieben, und der naechste Aufruf
 * derselben Nacht beginnt den Volllauf: Mit falscher Reihenfolge ist die Spitze
 * nicht mehr die Liste der gespielten Titel.
 *
 * **Ein Abrufsfehler beendet den Tag nicht mehr (Stufe 18f).** Bis hierher
 * schrieb jeder Fehler `-1`, und der Tag war erledigt. In der Nacht zum
 * 01.10.2026 ist das eingetreten: Die erste Seite kam durch, die zweite
 * bekam 403, und damit blieben 179 von 379 Titeln ohne frische Spielzeit,
 * waehrend 20 Aufrufe des Fensters leer liefen. Genau denselben Fall hat 18e
 * fuer den Sync geloest - dieser Schritt ist aelter als die Einsicht und hat
 * sie nie bekommen.
 *
 * Jetzt bleibt der Offset bei einem Fehler stehen, und der naechste Aufruf
 * holt fuenf Minuten spaeter dieselbe Seite erneut. Nach
 * FEHLVERSUCHE_HOECHSTENS Anlaeufen ruht der Tag wie bisher; jeder Fortschritt
 * setzt den Zaehler zurueck. Ein abgelehnter Token kommt hier nicht an: Den
 * wirft `psnSitzung` als PsnAuthError, bevor der Schritt laeuft.
 */
async function spielzeitLauf(
	repos: Repositories,
	psn: PsnClient,
	heute: string,
	lage: { stand: string | null; runde: SpielzeitRunde | null; neuestesRelease: number; zeile?: ZugangsZeile | null; melder?: AnmeldungMelder },
): Promise<SpielzeitErgebnis | null> {
	const { offset, bisher, faellig, lauf: gemerkt } = spielzeitStand(lage.stand, heute);
	if (!faellig) return null;
	const { runde, neuestesRelease } = lage;
	// Ein gemerkter Lauf "neu" (Stand von vor 18o-b) laeuft als Volllauf zu Ende.
	const lauf: SpielzeitLauf = gemerkt ?? spielzeitAnlass(runde, heute) ?? "spitze";
	const voll = lauf !== "spitze";

	const sitzung = psnSitzung(repos, psn, lage.zeile, lage.melder);
	const accessToken = await sitzung.token();
	// Ein Tag Spielraum: Bis zum Abend der letzten fertigen Nacht kann Sony
	// noch nachgezogen haben. Die Runde fehlt nur ohne Vorgeschichte, und dann
	// ist `spielzeitAnlass` schon "frist" - das `heute` ist nur der Typ.
	const spitzeBis = voll ? undefined : `${tagDavor(runde?.spitzeAm ?? heute)}T00:00:00Z`;
	const ergebnis = await spielzeitSchritt(repos, sitzung.psn, accessToken, offset, {
		spitzeBis,
		abschluss: ({ geholt, weiter, ungeordnet }) => {
			const stand = (wert: string) => repos.sync.fortschrittAnweisung(SCHLUESSEL_SPIELZEIT, wert);
			const raeumen = repos.credentials.fehlerStatusLoeschenAnweisung();
			// Fortschritt setzt den Zaehler zurueck: Gezaehlt werden Versuche an
			// derselben Stelle, nicht ueber die Nacht verteilte.
			if (ungeordnet) return [stand(`${heute}:0:0:sortierung`), raeumen];
			if (weiter) return [stand(`${heute}:${offset + geholt}:0:${lauf}`), raeumen];
			// Nur eine fertige Nacht schreibt die Runde: Ein gescheiterter
			// Volllauf ist beim naechsten Mal weiter faellig (`fehlerAm`-Regel,
			// 10.1), und die Spitze reicht dann entsprechend weiter zurueck.
			const neu: SpielzeitRunde = {
				vollAm: voll || !runde ? heute : runde.vollAm,
				release: voll || !runde ? neuestesRelease : runde.release,
				spitzeAm: heute,
			};
			return [
				stand(`${heute}:-1`),
				repos.sync.fortschrittAnweisung(SCHLUESSEL_SPIELZEIT_RUNDE, JSON.stringify(neu)),
				raeumen,
			];
		},
	});
	if (ergebnis.status === "fehler") {
		const versuche = bisher + 1;
		// Unter der Grenze bleibt der Offset stehen - der naechste Aufruf holt
		// dieselbe Seite. Erst danach ruht der Tag.
		await repos.sync.fortschrittSetzenWert(
			SCHLUESSEL_SPIELZEIT,
			versuche < FEHLVERSUCHE_HOECHSTENS ? `${heute}:${offset}:${versuche}:${lauf}` : `${heute}:-1`,
		);
		return { ...ergebnis, lauf, versuche };
	}
	return { ...ergebnis, lauf };
}

/**
 * Der Stand der lokalen Spielzeit-Zuordnung (Nachtrag 18o-b): die hoechste
 * Release-Id, bis zu der zugeordnet ist, und wie der letzte Lauf ausging.
 * `fertigAm` gegen `fehlerAm` (10.1): Ein Fehler laesst `release` beim alten
 * Wert, damit der naechste Tag es erneut versucht.
 */
export type ZuordnungStand = { release: number; fertigAm?: string; fehlerAm?: string };

/** Der gespeicherte Stand, gelesen; unlesbar zaehlt wie keiner. */
export function zuordnungStandAus(wert: string | null): ZuordnungStand | null {
	if (!wert) return null;
	try {
		const roh = JSON.parse(wert) as Partial<ZuordnungStand>;
		if (typeof roh.release !== "number") return null;
		return {
			release: roh.release,
			...(typeof roh.fertigAm === "string" ? { fertigAm: roh.fertigAm } : {}),
			...(typeof roh.fehlerAm === "string" ? { fehlerAm: roh.fehlerAm } : {}),
		};
	} catch {
		return null;
	}
}

/**
 * Bis zu welcher Release-Id schon zugeordnet ist. Fehlt der eigene Stand,
 * gilt die Runde des letzten Volllaufs - der hat bis dahin zugeordnet -, und
 * ohne beides 0: Dann ist der Schritt faellig, sobald es ein Release gibt.
 */
function zugeordnetBis(gespeichert: ZuordnungStand | null, runde: SpielzeitRunde | null): number {
	return gespeichert?.release ?? runde?.release ?? 0;
}

/**
 * Ist die lokale Zuordnung faellig? Rein, ohne D1 - alles steht in der Lage.
 * Ja, wenn seit dem letzten Lauf ein Release dazukam; nein am Tag eines
 * Fehlers, dann ruht sie bis morgen (`fehlerAm`, 10.1).
 */
export function zuordnungFaellig(
	gespeichert: ZuordnungStand | null,
	runde: SpielzeitRunde | null,
	neuestesRelease: number,
	heute: string,
): boolean {
	if (gespeichert?.fehlerAm === heute) return false;
	return neuestesRelease > zugeordnetBis(gespeichert, runde);
}

/**
 * Ein Lauf der lokalen Zuordnung (Nachtrag 18o-b). Der Stand
 * `{release, fertigAm}` steht im Schreib-Batch der Zuordnung
 * (`BesitzRepository.spielzeitZuordnen`) und rueckt nur mit ihr vor.
 *
 * Scheitert ein D1-Aufruf, ist nichts geschrieben; dann ein eigener Aufruf
 * mit `{release: <alter Wert>, fehlerAm}`, und die Verlaufszeile traegt einen
 * festen Text. Scheitert auch der, faellt die Ausnahme in den `catch` von
 * `scheduled` ("cron: abgebrochen") - ohne Marke versucht es der naechste
 * Aufruf erneut.
 */
async function spielzeitZuordnenLauf(
	repos: Repositories,
	heute: string,
	lage: { gespeichert: ZuordnungStand | null; runde: SpielzeitRunde | null; neuestesRelease: number },
): Promise<ZuordnungErgebnis> {
	const stand = (s: ZuordnungStand) => JSON.stringify(s);
	try {
		return await spielzeitZuordnenSchritt(repos, () => [
			repos.sync.fortschrittAnweisung(
				SCHLUESSEL_SPIELZEIT_ZUORDNUNG,
				stand({ release: lage.neuestesRelease, fertigAm: heute }),
			),
		]);
	} catch {
		await repos.sync.fortschrittSetzenWert(
			SCHLUESSEL_SPIELZEIT_ZUORDNUNG,
			stand({ release: zugeordnetBis(lage.gespeichert, lage.runde), fehlerAm: heute }),
		);
		return { status: "fehler", geprueft: 0, zugeordnet: 0, meldung: "Die Zuordnung der Spielzeit ist fehlgeschlagen." };
	}
}

/**
 * Der Stand der Kaufliste in app_setting (Stufe 18c, `fehlerAm` seit 18e).
 *
 * Seit Stufe 18t: Mitten im Lauf haelt er Laufbeginn, Anlass und die bisher
 * gemerkten Kaeufe; am Ende die Trophaeenlisten, die da ohne Release waren
 * (`ohneRelease`) - daran erkennt der naechste Aufruf eine neue.
 */
export type BesitzStand = {
	fertigAm?: string;
	fehlerAm?: string;
	start?: number;
	gesehen?: number[];
	begonnen?: string;
	anlass?: BesitzAnlass;
	gemerkt?: number;
	mitKonzept?: number;
	ohneRelease?: string[];
};

/** Was `GET /api/sync/status` ueber die Kaufliste sagt (Stufe 18e). */
export async function besitzStand(repos: Repositories): Promise<BesitzStand> {
	return besitzStandAus(await repos.sync.fortschritt(SCHLUESSEL_BESITZ));
}

/** Der gespeicherte Stand, gelesen - fuer Knopf, Status und Lage-Batch dieselbe Auswertung. */
export function besitzStandAus(stand: string | null): BesitzStand {
	if (!stand) return {};
	try {
		return JSON.parse(stand) as BesitzStand;
	} catch {
		return {};
	}
}

/**
 * Ob und warum die Kaufliste jetzt laeuft - `null` heisst "nicht faellig".
 * Rein, ohne D1: Der Cron hat alles im Lage-Batch gelesen.
 *
 * - Ein offener Lauf wird fortgesetzt, mit dem Anlass, mit dem er begann.
 * - `hand`: der Knopf, er ueberspringt die Frist (nicht die Blaetterung).
 * - `woche`: kein fertiger Lauf (nie gelaufen oder `fehlerAm`) oder die Frist
 *   von BESITZ_FRIST_TAGE ist um.
 * - `neu` (Stufe 18t): Unter den Trophaeenlisten ohne Release ist eine, die
 *   der letzte fertige Lauf nicht kannte. Neu gekaufte digitale Spiele kamen
 *   bis dahin erst mit der Woche an - und ohne Release gar nicht (16.4).
 *
 * **Fehlt die gemerkte Menge, ist nichts neu.** Ein Stand von vor 18t hat
 * keine; sonst loeste der erste Aufruf nach dem Deploy wegen einer Liste aus,
 * die schon lange ohne Release ist. Die Menge schreibt erst der naechste
 * fertige Lauf - bis dahin gilt allein die Woche.
 */
export function besitzAnlass(
	gespeichert: BesitzStand,
	heute: string,
	ohneRelease: readonly string[] | undefined,
	erzwingen = false,
): BesitzAnlass | null {
	if (typeof gespeichert.start === "number") return gespeichert.anlass ?? "woche";
	if (erzwingen) return "hand";
	if (!gespeichert.fertigAm || tageSeit(gespeichert.fertigAm, heute) >= BESITZ_FRIST_TAGE) return "woche";
	if (ohneRelease && gespeichert.ohneRelease) {
		const bekannt = new Set(gespeichert.ohneRelease);
		if (ohneRelease.some((id) => !bekannt.has(id))) return "neu";
	}
	return null;
}

/**
 * Eine Seite der Kaufliste, wenn sie faellig ist (`besitzAnlass`). `null`
 * heisst "nicht faellig".
 *
 * Der Stand haelt Startdatum, Blaetterung und die bisher gesehenen
 * PS+-Releases: Erst wenn alle Seiten da sind, raeumt `besitzSchritt` auf -
 * ein abgebrochener Lauf loescht nichts (7.7).
 *
 * **Ein Fehler ist kein "fertig" (Stufe 18e).** Bis dahin schrieben beide
 * Ausgaenge `{fertigAm}`, und ein gescheiterter Lauf sah aus wie ein
 * vollstaendiger - er legte den Schritt fuer sieben Tage still. Genau das ist
 * am 23.09.2026 passiert: Der erste Durchlauf ueberhaupt scheiterte auf
 * seiner ersten Seite, und weil die Marke dieselbe war, blieb es
 * unentdeckt, bis am 27.09.2026 auffiel, dass `digital_entitlement` keine
 * einzige Zeile mit `herkunft='psn'` haelt (7.7). Ein Fehler schreibt
 * deshalb `{fehlerAm}`: Der halbe Stand ist auch hier verworfen, damit der
 * naechste Durchlauf sauber von vorn beginnt und nichts loescht - aber die
 * Frist laeuft nicht, der naechste Abend versucht es erneut.
 *
 * `erzwingen` ueberspringt die Frist. Das nutzt der Knopf in den
 * Einstellungen: Ein Nutzer, der auf "Kaufliste jetzt abrufen" drueckt, will
 * nicht bis zum naechsten Termin warten.
 *
 * **Nach einem Lauf aus Anlass `neu` beginnt die Woche von vorn** (Stufe
 * 18t): Er ist ein vollstaendiger Lauf wie jeder andere, PS+ ist danach
 * abgeglichen, und ein zweiter wenige Tage spaeter brachte nichts, was die
 * naechste neue Liste nicht ohnehin ausloest.
 */
export async function besitzLauf(
	repos: Repositories,
	psn: PsnClient,
	heute: string,
	// `gespeichert` und `ohneRelease` hat der Cron im Lage-Batch gelesen
	// (Stufe 18j, 18t); der Knopf liest selbst.
	// `zeile`: die Zugangszeile aus dem Lage-Batch (Nachtrag 18q).
	optionen: {
		erzwingen?: boolean;
		gespeichert?: BesitzStand;
		ohneRelease?: readonly string[];
		zeile?: ZugangsZeile | null;
		melder?: AnmeldungMelder;
	} = {},
): Promise<BesitzErgebnis | null> {
	const gespeichert = optionen.gespeichert ?? (await besitzStand(repos));
	const laeuft = typeof gespeichert.start === "number";
	// Ohne gelesene Listen (der Knopf) kann `neu` nicht ausloesen - der Knopf
	// erzwingt ohnehin, und eine Fortsetzung braucht die Listen nicht.
	const lauf = besitzAnlass(gespeichert, heute, optionen.ohneRelease, optionen.erzwingen);
	if (lauf === null) return null;

	const sitzung = psnSitzung(repos, psn, optionen.zeile, optionen.melder);
	const accessToken = await sitzung.token();
	const gesehen = laeuft ? (gespeichert.gesehen ?? []) : [];
	const start = laeuft ? (gespeichert.start ?? 0) : 0;
	const jetzt = zeitpunkt();
	// Der Laufbeginn steht im Stand, damit die letzte Seite aufraeumen kann,
	// was seit dem Beginn nicht mehr kam. Ein Lauf, der vor 18t begann, hat
	// keinen und raeumt nicht auf - der naechste tut es.
	const begonnen = laeuft ? gespeichert.begonnen : jetzt;
	const ergebnis = await besitzSchritt(repos, sitzung.psn, accessToken, start, gesehen, {
		jetzt,
		...(begonnen !== undefined ? { begonnen } : {}),
	});

	if (ergebnis.status === "fehler") {
		await repos.sync.fortschrittSetzenWert(SCHLUESSEL_BESITZ, JSON.stringify({ fehlerAm: heute }));
		return { ...ergebnis, lauf };
	}
	// Fuer den Lauf bisher: Die Verlaufszeile verdichtet aufeinanderfolgende
	// Aufrufe zu "offen=3→41", und der letzte Wert ist dann der des Laufs.
	const gemerkt = (laeuft ? (gespeichert.gemerkt ?? 0) : 0) + ergebnis.gemerkt;
	const mitKonzept = (laeuft ? (gespeichert.mitKonzept ?? 0) : 0) + ergebnis.mitKonzept;
	// Am Ende die Listen ohne Release von jetzt - der Knopf liest sie selbst,
	// ein D1-Aufruf nur auf seiner letzten Seite.
	const ohneRelease = ergebnis.weiter
		? undefined
		: [...(optionen.ohneRelease ?? (await repos.trophaeen.listenOhneRelease()))];
	// Stand und "Zugang geglueckt" in EINEM Batch (Stufe 18p) - bis dahin zwei
	// Aufrufe. Scheitert er, steht weder das eine noch das andere; der Stand
	// von vorher bleibt, und der naechste Aufruf holt dieselbe Seite erneut.
	await repos.gemeinsam([
		repos.sync.fortschrittBaustein(
			SCHLUESSEL_BESITZ,
			ergebnis.weiter
				? JSON.stringify({ start: start + ergebnis.geholt, gesehen, begonnen, anlass: lauf, gemerkt, mitKonzept })
				: JSON.stringify({ fertigAm: heute, ohneRelease }),
		),
		repos.credentials.fehlerStatusLoeschenBaustein(),
	] as const);
	return { ...ergebnis, gemerkt, mitKonzept, lauf };
}

/**
 * Ein geglueckter PSN-Abruf raeumt ein altes 'fehler' am Zugang weg
 * (Stufe 18e).
 *
 * Am Schritt, nicht am Cron: Sonst hat der Knopf "Kaufliste jetzt abrufen"
 * es nicht, und genau das ist am 27.09.2026 passiert - der Handlauf holte
 * 210 Berechtigungen, und in den Einstellungen stand weiter "Fehler beim
 * letzten Versuch". `last_success_at` bleibt dem Sync vorbehalten: Es
 * bedeutet "der Trophäenstand ist von da".
 */
async function zugangGeglueckt(repos: Repositories): Promise<void> {
	await repos.credentials.fehlerStatusLoeschen();
}

/** Der Tag vor einem ISO-Datum (YYYY-MM-DD). */
function tagDavor(tag: string): string {
	return new Date(Date.parse(`${tag}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
}

/** Ganze Tage zwischen zwei ISO-Datumsangaben (YYYY-MM-DD). */
function tageSeit(vorher: string, heute: string): number {
	const a = Date.parse(`${vorher}T00:00:00Z`);
	const b = Date.parse(`${heute}T00:00:00Z`);
	if (Number.isNaN(a) || Number.isNaN(b)) return Number.POSITIVE_INFINITY;
	return Math.floor((b - a) / 86_400_000);
}

/**
 * Ein Cron-Versuch je Nacht: nicht nach einem eigenen Lauf von heute, nicht
 * nach einem erfolgreichen Handabruf von heute - wohl aber nach einem
 * fehlgeschlagenen oder abgebrochenen Handlauf. Ohne NPSSO oder mit
 * abgelaufenem Zugang fragt `entscheide` gar nicht erst: Sonst stuende jede
 * Nacht eine Fehlerzeile in der Historie.
 */
function syncFaellig(heutige: readonly SyncLauf[]): boolean {
	return !heutige.some((l) => l.started_by === "cron" || l.status === "erfolg");
}

/**
 * Die Zahlen eines Ausgangs fuer `cron_stand` (Stufe 18j). Nur was war - ob
 * es schlimm ist, entscheiden die Betriebswarnungen beim Lesen (16.2).
 * Einen Rest (`offen`) meldete im Cron nur der Store-Schritt; seit 20j steht
 * er in der Action, und ihr Ausgang traegt ihn (`POST /api/sync/store/ausgang`).
 */
export function cronFakt(am: string, e: CronErgebnis): CronFakt {
	const meldung = Boolean(
		e.meldung ||
			e.sync?.meldung ||
			e.spielzeit?.meldung ||
			e.besitz?.meldung ||
			e.zuordnung?.meldung ||
			e.auffrischen?.meldung ||
			e.physisch?.meldung,
	);
	return { am, getan: e.getan, meldung };
}

/**
 * Eine Zeile fuers Log - nur Zahlen und feste Texte. `observability.logs`
 * ist eingeschaltet; die Meldungen aus den Schritten sind bereits bereinigt
 * (meldungFuer), Fremdtext kommt hier nicht vorbei.
 */
export function cronLogzeile(e: CronErgebnis): string {
	const teile = [`cron: ${e.getan}`];
	// Nur was zu sagen ist: Seit Stufe 18e stehen zwei Cron-Eintraege
	// dahinter, und "erschienen=0" in jeder Zeile des PSN-Fensters waere eine
	// Zahl, die es dort gar nicht gibt. Der Zeitstempel ist das
	// Lebenszeichen, nicht die Null.
	if (e.bereich && e.bereich !== "alles") teile.push(`bereich=${e.bereich}`);
	if (e.erschienen) teile.push(`erschienen=${e.erschienen}`);
	if (e.abgebrochen) teile.push(`abgebrochen=${e.abgebrochen}`);
	if (e.geloescht) teile.push(`geloescht=${e.geloescht}`);
	// Hinter dem Bereich (scripts/nacht.mjs liest die ersten beiden Stellen) und
	// vor jeder Meldung. Ob das Access Token wiederverwendet wurde, steht nicht
	// da: kein Feld heisst "nicht angemeldet".
	if (e.anmeldung) {
		teile.push(`anmeldung=${e.anmeldung.weg}`);
		if (e.anmeldung.weg !== "refresh") teile.push(`grund=${e.anmeldung.grund}`);
	}
	if (e.sync) {
		teile.push(`sync=${e.sync.status}/${e.sync.phase}`);
		// In der Normalisierung bewegt sich der Offset nicht - er ist dort fest
		// 0, der Fortschritt sind die noch offenen Rohantworten. Fuenf Aufrufe
		// schrieben deshalb fuenfmal `offset=0`: Eine Seite, die immer wieder
		// scheitert, sah im Verlauf aus wie ein gesunder Lauf (Befund vom
		// 24.09.2026). `offeneSeiten` fuellt nur der Normalisierungsschritt -
		// fehlt es, ist der Offset die Zahl, die sich bewegt.
		if (e.sync.offeneSeiten === undefined) teile.push(`offset=${e.sync.offset}`);
		else teile.push(`offen=${e.sync.offeneSeiten}`);
		if (e.sync.status === "erfolg") teile.push(`titel=${e.sync.titlesSeen ?? 0}`, `eingereiht=${e.sync.eingereiht ?? 0}`);
		// Der Fehlversuch steht als Zahl da, damit "dreimal dieselbe Seite"
		// nicht wie "drei Seiten geholt" aussieht (Stufe 18e).
		if (e.sync.fehlversuche) teile.push(`versuch=${e.sync.fehlversuche}/${FEHLVERSUCHE_HOECHSTENS}`);
		if (e.sync.meldung) teile.push(`meldung="${e.sync.meldung}"`);
	}
	if (e.trophaeen) {
		// `trophaeen=null` heisst: PSN kennt diese Liste nicht mehr. Die Zeile
		// sagt das als Wort, damit es sich nicht als "0 Trophaeen geholt"
		// liest - das waere dieselbe Zahl mit einer ganz anderen Ursache.
		teile.push(
			`liste=${e.trophaeen.npCommunicationId}`,
			e.trophaeen.trophaeen === null ? "trophaeen=unbekannt" : `trophaeen=${e.trophaeen.trophaeen}`,
		);
		if (e.trophaeen.gruppen) teile.push(`gruppen=${e.trophaeen.gruppen}`);
	}
	if (e.level) teile.push(`level=${e.level}`);
	if (e.jahre) teile.push(`jahre=${e.jahre}`);
	// Nur Zahlen (Nachtrag 18o-b); "zugeordnet=0" steht da, denn auch ein
	// Lauf ohne Treffer hat seine Arbeit getan.
	if (e.zuordnung) {
		teile.push(`geprueft=${e.zuordnung.geprueft}`, `zugeordnet=${e.zuordnung.zugeordnet}`);
		if (e.zuordnung.meldung) teile.push(`meldung="${e.zuordnung.meldung}"`);
	}
	if (e.spielzeit) {
		teile.push(
			`spielzeit=${e.spielzeit.status}`,
			// Die drei Zahlen sind ein Trichter: `geholt` ist die Seite von
			// Sony, `geschrieben` was den Plattformfilter ueberlebt hat,
			// `zugeordnet` was davon an einem Release haengt. Ohne die
			// mittlere las sich `geholt=200 zugeordnet=117` als 83 nicht
			// zugeordnete Spiele - es waren die Streaming-Apps (24.09.2026).
			`geholt=${e.spielzeit.geholt}`,
			`geschrieben=${e.spielzeit.geschrieben}`,
			`zugeordnet=${e.spielzeit.zugeordnet}`,
		);
		// Sagt, warum es heute nur eine Seite war oder doch der ganze Bestand.
		if (e.spielzeit.lauf) teile.push(`lauf=${e.spielzeit.lauf}`);
		if (e.spielzeit.ungeordnet) teile.push("sortierung=abweichend");
		// Wie beim Sync (18e): Die Zahl trennt "dreimal dieselbe Seite" von
		// "drei Seiten geholt".
		if (e.spielzeit.versuche) teile.push(`versuch=${e.spielzeit.versuche}/${FEHLVERSUCHE_HOECHSTENS}`);
		if (e.spielzeit.meldung) teile.push(`meldung="${e.spielzeit.meldung}"`);
	}
	if (e.besitz) {
		teile.push(
			`besitz=${e.besitz.status}`,
			`geholt=${e.besitz.geholt}`,
			`kauf=${e.besitz.kauf}`,
			`plus=${e.besitz.plus}`,
			`entfallen=${e.besitz.entfallen}`,
			// Kaeufe ohne Spiel in der Sammlung, im Lauf bisher (Stufe 18t) -
			// nur Zahlen, nie ein Titel.
			`offen=${e.besitz.gemerkt}`,
			`konzept=${e.besitz.mitKonzept}`,
		);
		// Warum die Kaufliste lief: `woche` oder `neu` (Stufe 18t).
		if (e.besitz.lauf) teile.push(`lauf=${e.besitz.lauf}`);
		if (e.besitz.erledigt) teile.push(`erledigt=${e.besitz.erledigt}`);
		// Cross-Gen-Kaeufe der Seite (Nachtrag f1o) - der Pruefstein der Vermutung.
		if (e.besitz.auchPlattform) teile.push(`auchplattform=${e.besitz.auchPlattform}`);
		if (e.besitz.meldung) teile.push(`meldung="${e.besitz.meldung}"`);
	}
	if (e.auffrischen) {
		teile.push(
			`auffrischen=${e.auffrischen.status}`,
			`angefragt=${e.auffrischen.angefragt}`,
			`aktualisiert=${e.auffrischen.aktualisiert}`,
			`ohneAntwort=${e.auffrischen.ohneAntwort ?? 0}`,
		);
		if (e.auffrischen.meldung) teile.push(`meldung="${e.auffrischen.meldung}"`);
	}
	if (e.auffrischenGekappt) {
		teile.push(`auffrischen=grenze`, `aufrufe=${e.auffrischenGekappt.aufrufe}/${e.auffrischenGekappt.grenze}`);
	}
	if (e.meldung) teile.push(`meldung="${e.meldung}"`);
	if (e.physisch) {
		teile.push(`physisch=${e.physisch.status}`, `angefragt=${e.physisch.angefragt}`, `gesetzt=${e.physisch.gesetzt}`);
		if (e.physisch.meldung) teile.push(`meldung="${e.physisch.meldung}"`);
	}
	return teile.join(" ");
}
