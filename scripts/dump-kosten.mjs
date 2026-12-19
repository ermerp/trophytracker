/**
 * Was eine Anweisung eines Dumps an geschriebenen Zeilen kostet, so wie D1
 * zaehlt (`meta.rows_written`).
 *
 * Gemessen gegen die lokale D1 am 19.12.2026: Eine Zeile kostet 1 und dazu 1 je
 * Indexeintrag, auch im impliziten Index von UNIQUE und TEXT PRIMARY KEY. Ein
 * Teilindex zaehlt nur, wo seine Bedingung zutrifft; bei WITHOUT ROWID IST der
 * Primaerschluessel die Tabelle. AUTOINCREMENT schreibt den Zaehler mit.
 *
 * Gezaehlt wird am Schema des Dumps, nicht an einer Liste hier: Jedes INSERT
 * laeuft einmal gegen eine leere Tabelle im Speicher, wird gezaehlt und wieder
 * geloescht.
 */
import { DatabaseSync } from "node:sqlite";
import { art } from "./dump-ordnen.mjs";
import { insertTabelle } from "./dump-teilen.mjs";

export function kostenMesser(anweisungen) {
	const db = new DatabaseSync(":memory:");
	db.exec("PRAGMA foreign_keys=OFF");
	for (const gruppe of ["tabelle", "rest"]) {
		for (const a of anweisungen) if (art(a) === gruppe) db.exec(a);
	}
	const tabellen = new Map();

	return (anweisung) => {
		const a = art(anweisung);
		if (a === "tabelle") return { geschrieben: tabelleAnlegen(db, anweisung), id: null };
		// Ein Index kostet 1 (seine Eintraege stecken in den Zeilen), eine View 2.
		if (a === "rest") return { geschrieben: /\bVIEW\b/i.test(anweisung.slice(0, 40)) ? 2 : 1, id: null };
		const name = insertTabelle(anweisung);
		// DELETE FROM sqlite_sequence: ein Zaehler. Anderes schreibt `d1 export` nicht.
		if (name === null) return { geschrieben: 1, id: null };

		if (!tabellen.has(name)) tabellen.set(name, tabelleVorbereiten(db, name));
		const t = tabellen.get(name);
		t.leeren.run();
		db.exec(anweisung);
		const { geschrieben, id } = t.zaehlen.get();
		t.leeren.run();
		return { geschrieben: geschrieben + t.zaehler, id };
	};
}

const zitiert = (name) => `"${name.replaceAll('"', '""')}"`;

const istAutoindex = (index, ohneRowid) => index.origin !== "c" && !(ohneRowid && index.origin === "pk");

function tabelleVorbereiten(db, name) {
	const { wr: ohneRowid } = db.prepare("SELECT wr FROM pragma_table_list(?) WHERE schema = 'main'").get(name);
	const schema = db.prepare("SELECT sql FROM sqlite_master WHERE name = ?");
	const je = ["1"];
	for (const index of db.prepare("SELECT name, origin, partial FROM pragma_index_list(?)").all(name)) {
		if (index.partial) {
			const bedingung = /\bWHERE\b([\s\S]+)$/i.exec(schema.get(index.name).sql)[1];
			je.push(`((${bedingung}\n) IS TRUE)`);
		} else if (index.origin === "c" || istAutoindex(index, ohneRowid)) je.push("1");
	}
	const sql = schema.get(name)?.sql ?? "";
	return {
		leeren: db.prepare(`DELETE FROM ${zitiert(name)}`),
		zaehlen: db.prepare(
			`SELECT COALESCE(SUM(${je.join(" + ")}), 0) AS geschrieben, ${ohneRowid ? "NULL" : "MAX(rowid)"} AS id FROM ${zitiert(name)}`,
		),
		zaehler: /\bAUTOINCREMENT\b/i.test(sql) ? 1 : 0,
	};
}

/** Zwei Zeilen je Tabelle und eine je impliziten Index; der erste Zaehler legt sqlite_sequence an. */
function tabelleAnlegen(db, anweisung) {
	const name = /\bTABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?(?:"([^"]+)"|(\w+))/i.exec(anweisung);
	const tabelle = name[1] ?? name[2];
	const { wr: ohneRowid } = db.prepare("SELECT wr FROM pragma_table_list(?) WHERE schema = 'main'").get(tabelle);
	const autoindizes = db
		.prepare("SELECT origin FROM pragma_index_list(?)")
		.all(tabelle)
		.filter((i) => istAutoindex(i, ohneRowid)).length;
	return 2 + autoindizes + (/\bAUTOINCREMENT\b/i.test(anweisung) ? 2 : 0);
}
