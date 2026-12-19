/**
 * Einen D1-Dump in Teile schneiden, von denen jeder an einem Tag hineinpasst.
 *
 * Der Free Tier erlaubt 100 000 geschriebene Zeilen je Tag (UTC) und Konto, und
 * jeder Indexeintrag zaehlt als eigene Zeile. Das Einspielen kostete am
 * 19.12.2026 schon 87 194, bei rund 620 mehr je Tag (Abschnitt 14.3).
 *
 * Teil 1 traegt alles ausser den Zeilen der drei grossen Tabellen: das ganze
 * Schema samt Indizes und Views und jede Entscheidung des Nutzers. Damit laeuft
 * die Anwendung schon. Die weiteren Teile tragen nur noch Zeilen der drei, so
 * viele wie ins Budget passen; eine Tabelle darf ueber Teile reichen.
 *
 * Zwischen zwei Teilen darf die Anwendung schreiben. Dafuer drei Vorkehrungen:
 *
 * 1. **Die Zeile mit der hoechsten Id steht in Teil 1.** SQLite vergibt
 *    MAX(rowid) + 1, neue Zeilen landen damit hinter allem, was noch kommt.
 * 2. **Ab Teil 2 `INSERT OR IGNORE`.** Hat der Sync eine Trophaeenliste neu
 *    geschrieben, ist sie juenger als der Dump und gewinnt.
 * 3. **Am Ende jedes weiteren Teils fallen Zeilen ohne Elternzeile weg.** D1
 *    beachtet `PRAGMA foreign_keys=OFF` nicht (lokal gemessen am 19.12.2026)
 *    und prueft am Ende der Transaktion: Ein einziger Preis zu einem
 *    inzwischen geloeschten Release liesse sonst den ganzen Teil scheitern.
 *
 * Was eine Anweisung kostet, sagt `messen` von aussen (dump-kosten.mjs). So
 * bleibt die Aufteilung ohne node:sqlite testbar.
 */
import { art } from "./dump-ordnen.mjs";

/** Zeilen je Teil. Der Rest bis 100 000 gehoert der Tageslast (4 000 bis 7 500). */
export const HOECHSTENS_JE_TEIL = 85_000;

/** Die grossen Tabellen in Einspielreihenfolge; keine traegt eine Entscheidung des Nutzers. */
const GROSSE = [
	{ tabelle: "trophy_group", spalte: "np_communication_id", eltern: "trophy_progress" },
	{ tabelle: "trophy", spalte: "np_communication_id", eltern: "trophy_progress" },
	{ tabelle: "price_snapshot", spalte: "release_id", eltern: "release", elternSpalte: "id" },
];

// Am Anfang verankert: Derselbe Text in einem Spieltitel ist keine Anweisung.
const INSERT_KOPF = /^((?:\s|--[^\n]*\n|\/\*[\s\S]*?\*\/)*)INSERT\s+INTO\s+(?:"([^"]+)"|(\w+))/i;

/** Zieltabelle eines INSERT, sonst null. */
export function insertTabelle(anweisung) {
	const treffer = INSERT_KOPF.exec(anweisung);
	return treffer ? (treffer[2] ?? treffer[3]) : null;
}

const oderIgnorieren = (anweisung) => anweisung.replace(/INSERT\s+INTO/i, "INSERT OR IGNORE INTO");

const ohneElternLoeschen = ({ tabelle, spalte, eltern, elternSpalte = spalte }) =>
	`DELETE FROM "${tabelle}" WHERE ${spalte} NOT IN (SELECT ${elternSpalte} FROM "${eltern}");`;

/**
 * `anweisungen` kommt aus `anweisungenZerlegen`, `messen(anweisung)` liefert
 * `{ geschrieben, id }`: die geschriebenen Zeilen samt Indexeintraegen und bei
 * einem INSERT die hoechste vergebene Id (null, wo die Tabelle keine hat).
 *
 * Ein Teil ueber `hoechstens` kann nur der erste sein; der Aufrufer prueft
 * `geschrieben` und warnt.
 */
export function inTeileOrdnen(anweisungen, messen, hoechstens = HOECHSTENS_JE_TEIL) {
	const gruppen = { pragma: [], tabelle: [], daten: [], rest: [] };
	for (const sql of anweisungen) {
		const a = art(sql);
		// PRAGMAs stehen in jedem Teil und schreiben nichts. Ein DELETE gehoert
		// zu den Daten und behaelt seinen Platz (dump-ordnen.mjs).
		const gemessen = a === "pragma" ? { geschrieben: 0, id: null } : messen(sql);
		gruppen[a === "loeschung" ? "daten" : a].push({ sql, ...gemessen });
	}
	const pragmas = [{ sql: "PRAGMA foreign_keys=OFF;", geschrieben: 0 }, ...gruppen.pragma];

	const teil = (eintraege) => {
		const alle = [...pragmas, ...eintraege];
		return {
			sql: `${alle.map((e) => e.sql).join("\n")}\n`,
			anweisungen: alle.length,
			inserts: eintraege.filter((e) => art(e.sql) === "daten").length,
			geschrieben: summe(alle),
		};
	};
	const erster = (daten) => teil([...gruppen.tabelle, ...daten, ...gruppen.rest]);

	const ungeteilt = erster(gruppen.daten);
	if (ungeteilt.geschrieben <= hoechstens) return [ungeteilt];

	const spaeter = new Map(GROSSE.map((g) => [g.tabelle, []]));
	for (const e of gruppen.daten) spaeter.get(insertTabelle(e.sql))?.push(e);
	for (const [tabelle, zeilen] of spaeter) {
		const hoechste = zeilen.reduce((a, b) => ((b.id ?? -Infinity) > (a?.id ?? -Infinity) ? b : a), null);
		if (hoechste) spaeter.set(tabelle, zeilen.filter((e) => e !== hoechste));
	}
	const verschoben = new Set([...spaeter.values()].flat());

	const teile = [erster(gruppen.daten.filter((e) => !verschoben.has(e)))];
	let offen = [];
	let geschrieben = 0;
	const abschliessen = () => {
		if (offen.length === 0) return;
		const tabellen = new Set(offen.map((e) => e.tabelle));
		const aufraeumen = GROSSE.filter((g) => tabellen.has(g.tabelle)).map((g) => ({
			sql: ohneElternLoeschen(g),
			geschrieben: 0,
		}));
		teile.push(teil([...offen, ...aufraeumen]));
		offen = [];
		geschrieben = 0;
	};
	for (const [tabelle, zeilen] of spaeter) {
		for (const e of zeilen) {
			if (geschrieben + e.geschrieben > hoechstens) abschliessen();
			offen.push({ ...e, sql: oderIgnorieren(e.sql), tabelle });
			geschrieben += e.geschrieben;
		}
	}
	abschliessen();
	return teile;
}

const summe = (eintraege) => eintraege.reduce((n, e) => n + e.geschrieben, 0);
