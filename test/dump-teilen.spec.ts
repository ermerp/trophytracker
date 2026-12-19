import { describe, it, expect } from "vitest";
// Reine JS-Module, bewusst ausserhalb von src/ - allowJs loest sie auf.
import { anweisungenZerlegen, fuerWiederherstellungOrdnen } from "../scripts/dump-ordnen.mjs";
import { inTeileOrdnen, insertTabelle } from "../scripts/dump-teilen.mjs";

/**
 * Die Wiederherstellung in Tagesteilen (Abschnitt 14.3).
 *
 * Was eine Anweisung kostet, zaehlt im Betrieb scripts/dump-kosten.mjs mit
 * node:sqlite - das gibt es in workerd nicht. Hier steht ein einfacher Messer:
 * jede Anweisung eine Zeile, jeder Preis zwei (ein Index).
 */

type Teil = { sql: string; anweisungen: number; inserts: number; geschrieben: number };

const messen = (sql: string) => {
	if (!sql.startsWith("INSERT")) return { geschrieben: 1, id: null };
	const preis = sql.startsWith('INSERT INTO "price_snapshot"');
	return { geschrieben: preis ? 2 : 1, id: preis ? Number(/VALUES\((\d+)/.exec(sql)?.[1]) : null };
};

const zerlegt = (sql: string) => anweisungenZerlegen(sql) as string[];
const teilen = (dump: string, hoechstens: number) => inTeileOrdnen(zerlegt(dump), messen, hoechstens) as Teil[];

const KOPF = ["PRAGMA defer_foreign_keys=TRUE;"];
const KLEIN = [
	"CREATE TABLE game (id INTEGER PRIMARY KEY, title TEXT);",
	`INSERT INTO "game" ("id","title") VALUES(1,'Assassin''s Creed; II');`,
	`INSERT INTO "game" ("id","title") VALUES(2,'Seltsam; INSERT INTO "trophy" VALUES(1);');`,
	"DELETE FROM sqlite_sequence;",
	`INSERT INTO "sqlite_sequence" ("name","seq") VALUES('d1_migrations',54);`,
	"CREATE TABLE trophy_progress (np_communication_id TEXT PRIMARY KEY);",
	`INSERT INTO "trophy_progress" ("np_communication_id") VALUES('L1');`,
];
// Die hoechste Id steht absichtlich nicht am Ende.
const PREISE = [
	"CREATE TABLE price_snapshot (id INTEGER PRIMARY KEY, release_id INTEGER REFERENCES release(id));",
	...[1, 2, 9, 3, 4].map((id) => `INSERT INTO "price_snapshot" ("id","release_id") VALUES(${id},1);`),
];
const TROPHAEEN = [
	"CREATE TABLE trophy (np_communication_id TEXT, trophy_id INTEGER, name TEXT, PRIMARY KEY (np_communication_id, trophy_id)) WITHOUT ROWID;",
	...[0, 1, 2, 3].map((n) => `INSERT INTO "trophy" ("np_communication_id","trophy_id","name") VALUES('L1',${n},'Los; INSERT INTO "game" ''${n}''');`),
	"CREATE TABLE trophy_group (np_communication_id TEXT, group_id TEXT, PRIMARY KEY (np_communication_id, group_id)) WITHOUT ROWID;",
	`INSERT INTO "trophy_group" ("np_communication_id","group_id") VALUES('L1','default');`,
];
const ENDE = [
	`CREATE TABLE IF NOT EXISTS "release" (id INTEGER PRIMARY KEY);`,
	`INSERT INTO "release" ("id") VALUES(1);`,
	"CREATE INDEX idx_price_release ON price_snapshot(release_id);",
	"CREATE INDEX idx_trophy ON trophy(name);",
	"CREATE VIEW v_spiele AS SELECT id FROM game;",
];
const DUMP = [...KOPF, ...KLEIN, ...PREISE, ...TROPHAEEN, ...ENDE].join("\n");

/** Ziel je INSERT eines Teils, auch fuer INSERT OR IGNORE. */
const ziele = (teil: Teil) =>
	zerlegt(teil.sql)
		.filter((a) => a.startsWith("INSERT"))
		.map((a) => insertTabelle(a.replace("OR IGNORE ", "")));

describe("inTeileOrdnen", () => {
	const teile = teilen(DUMP, 17);
	const [erster, ...weitere] = teile;

	it("legt in Teil 1 das ganze Schema und alle Daten ausser denen der drei grossen Tabellen", () => {
		const a = zerlegt(erster.sql);
		expect(a.filter((x) => x.startsWith("CREATE"))).toEqual([
			...zerlegt(DUMP).filter((x) => x.startsWith("CREATE TABLE")),
			...ENDE.slice(2),
		]);
		expect(ziele(erster)).toEqual(["game", "game", "sqlite_sequence", "trophy_progress", "price_snapshot", "release"]);
	});

	it("legt in die weiteren Teile nur die drei, Gruppen vor Trophaeen vor Preisen", () => {
		expect(weitere.flatMap(ziele)).toEqual([
			"trophy_group",
			...Array(4).fill("trophy"),
			...Array(4).fill("price_snapshot"),
		]);
		expect(weitere.map((t) => t.sql).join("")).not.toContain("CREATE");
	});

	it("legt die Zeile mit der hoechsten Id in Teil 1", () => {
		expect(erster.sql).toContain('INSERT INTO "price_snapshot" ("id","release_id") VALUES(9,1);');
		expect(erster.sql.match(/INTO "price_snapshot"/g)).toHaveLength(1);
	});

	it("haelt das Budget in jedem Teil ein, und eine Tabelle darf ueber Teile reichen", () => {
		const eng = teilen(DUMP, 3).slice(1);
		for (const t of eng) expect(t.geschrieben).toBeLessThanOrEqual(3);
		// 1 Gruppe + 2 Trophaeen | 2 Trophaeen | je ein Preis zu 2 Zeilen
		expect(eng.map((t) => t.geschrieben)).toEqual([3, 2, 2, 2, 2, 2]);
		expect(eng.map(ziele)[1]).toEqual(["trophy", "trophy"]);
	});

	it("sagt, wie viel Teil 1 schreibt, auch wenn er allein ueber dem Budget liegt", () => {
		// 15 andere Anweisungen plus der Preis mit der hoechsten Id zu zwei Zeilen.
		expect(teilen(DUMP, 3)[0].geschrieben).toBe(17);
	});

	it.each([3, 4, 8, 17])("verliert bei Budget %i keine Anweisung und verdoppelt keine", (hoechstens) => {
		const alle = teilen(DUMP, hoechstens)
			.flatMap((t) => zerlegt(t.sql))
			.filter((a) => !a.startsWith("PRAGMA") && !a.startsWith('DELETE FROM "'))
			.map((a) => a.replace(/^INSERT OR IGNORE/, "INSERT"));
		const erwartet = zerlegt(DUMP).filter((a) => !a.startsWith("PRAGMA"));
		expect(alle.sort()).toEqual(erwartet.sort());
	});

	it("ueberschreibt ab Teil 2 nichts Vorhandenes und laesst Teil 1 unveraendert", () => {
		expect(erster.sql).not.toContain("OR IGNORE");
		for (const t of weitere) {
			for (const a of zerlegt(t.sql).filter((x) => x.startsWith("INSERT"))) expect(a).toMatch(/^INSERT OR IGNORE INTO "/);
		}
		// Nur der Kopf wird umgeschrieben, nicht derselbe Text im Wert.
		expect(weitere[0].sql).toContain(`'Los; INSERT INTO "game" ''0'''`);
	});

	it("beginnt jeden Teil mit den PRAGMAs", () => {
		expect(teile.length).toBeGreaterThan(1);
		for (const t of teile) expect(t.sql.split("\n").slice(0, 2)).toEqual(["PRAGMA foreign_keys=OFF;", KOPF[0]]);
	});

	it("raeumt am Ende jedes weiteren Teils Zeilen ohne Elternzeile weg, nur fuer seine Tabellen", () => {
		const loeschungen = teilen(DUMP, 3).map((t) => zerlegt(t.sql).filter((a) => a.startsWith('DELETE FROM "')));
		expect(loeschungen[0]).toEqual([]);
		expect(loeschungen[2]).toEqual([
			'DELETE FROM "trophy" WHERE np_communication_id NOT IN (SELECT np_communication_id FROM "trophy_progress");',
		]);
		expect(loeschungen[3]).toEqual(['DELETE FROM "price_snapshot" WHERE release_id NOT IN (SELECT id FROM "release");']);
		expect(zerlegt(teilen(DUMP, 3)[3].sql).at(-1)).toBe(loeschungen[3][0]);
	});

	it("braucht nur einen Teil, wenn alles hineinpasst, und der ist der ungeteilte Weg", () => {
		const alles = teilen(DUMP, 1000);
		expect(alles).toHaveLength(1);
		expect(alles[0].sql).toBe((fuerWiederherstellungOrdnen(DUMP) as { sql: string }).sql);
		// Genau am Budget ist es noch einer, eine Zeile darunter nicht mehr.
		expect(teilen(DUMP, alles[0].geschrieben)).toHaveLength(1);
		expect(teilen(DUMP, alles[0].geschrieben - 1).length).toBeGreaterThan(1);
	});

	it("kommt mit einer Sicherung zurecht, der grosse Tabellen fehlen", () => {
		const ohneTrophaeen = [...KOPF, ...KLEIN, ...PREISE, ENDE[0], ENDE[1]].join("\n");
		const t = teilen(ohneTrophaeen, 13);
		expect(t.slice(1).flatMap(ziele)).toEqual(Array(4).fill("price_snapshot"));
		expect(t.map((x) => x.sql).join("")).not.toContain('DELETE FROM "trophy');
		// Fehlen alle drei, gibt es nichts abzutrennen - auch ueber dem Budget.
		expect(teilen([...KOPF, ...KLEIN].join("\n"), 2)).toHaveLength(1);
	});
});

describe("insertTabelle", () => {
	it("liest das Ziel, nicht den Text im Wert", () => {
		expect(insertTabelle(`INSERT INTO "game" VALUES('INSERT INTO "trophy"');`)).toBe("game");
		expect(insertTabelle(`-- Kommentar\nINSERT INTO trophy_group VALUES(1);`)).toBe("trophy_group");
		expect(insertTabelle("DELETE FROM sqlite_sequence;")).toBeNull();
	});
});
