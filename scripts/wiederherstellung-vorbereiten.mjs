#!/usr/bin/env node
/**
 * Macht aus einem D1-Dump Dateien, die sich einspielen lassen - je UTC-Tag eine.
 *
 *   node scripts/wiederherstellung-vorbereiten.mjs backup.sql restore.sql
 *
 * schreibt restore-1.sql, restore-2.sql, ... neben das genannte Ziel. Warum der
 * Dump geordnet werden muss, steht in scripts/dump-ordnen.mjs, warum und wie er
 * geteilt wird, in scripts/dump-teilen.mjs.
 *
 * Der vollstaendige Ablauf steht in der README unter "Wiederherstellung" -
 * einschliesslich des PRAGMA foreign_key_check danach, das hier bewusst
 * NICHT mit erledigt wird: Es gehoert an die fertige Datenbank, nicht an die
 * Datei.
 *
 * Ausgabe sind nur Zahlen. Ein Dump traegt die vollstaendige Sammlung, und
 * dieses Repository ist oeffentlich.
 */
import { readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname, extname, join, resolve } from "node:path";
import { kostenMesser } from "./dump-kosten.mjs";
import { anweisungenZerlegen, art } from "./dump-ordnen.mjs";
import { HOECHSTENS_JE_TEIL, inTeileOrdnen } from "./dump-teilen.mjs";

const [quelle, ziel] = process.argv.slice(2);
if (!quelle || !ziel) {
	console.error("Aufruf: node scripts/wiederherstellung-vorbereiten.mjs <backup.sql> <ziel.sql>");
	process.exit(2);
}

const ordner = dirname(ziel);
const endung = extname(ziel);
const stamm = basename(ziel, endung);
const teilDatei = (n) => join(ordner, `${stamm}-${n}${endung}`);
const istTeil = (name) =>
	name.startsWith(`${stamm}-`) && name.endsWith(endung) && /^[1-9]\d*$/.test(name.slice(stamm.length + 1, name.length - endung.length));

// Alte Teile werden unten geloescht - die Quelle darf keiner davon sein.
if (resolve(dirname(quelle)) === resolve(ordner) && istTeil(basename(quelle))) {
	console.error("::error::Die Quelle hiesse wie ein Teil am Ziel und wuerde ueberschrieben - anderes Ziel nennen.");
	process.exit(2);
}

const anweisungen = anweisungenZerlegen(readFileSync(quelle, "utf8"));
if (!anweisungen.some((a) => art(a) === "tabelle")) {
	console.error("::error::Keine CREATE-TABLE-Anweisung gefunden - ist das ein D1-Dump?");
	process.exit(1);
}
const teile = inTeileOrdnen(anweisungen, kostenMesser(anweisungen));

// Ein uebrig gebliebener Teil aus einem groesseren Lauf saehe aus wie einer von heute.
const alte = readdirSync(ordner).filter(istTeil);
for (const name of alte) rmSync(join(ordner, name));

const zahl = (n) => String(n).padStart(8);
console.log(`Gelesen: ${quelle} (${anweisungen.length} Anweisungen)`);
if (alte.length > 0) console.log(`Geloescht: ${alte.length} Teil(e) aus einem frueheren Lauf`);
console.log("Teil  Anweisungen    INSERT  geschriebene Zeilen (geschaetzt)  Datei");
teile.forEach((t, i) => {
	writeFileSync(teilDatei(i + 1), t.sql, "utf8");
	console.log(
		`${String(i + 1).padStart(4)}     ${zahl(t.anweisungen)}  ${zahl(t.inserts)}  ${String(t.geschrieben).padStart(32)}  ${teilDatei(i + 1)}`,
	);
});

if (teile[0].geschrieben > HOECHSTENS_JE_TEIL) {
	console.error(
		`::warning::Teil 1 schreibt ${teile[0].geschrieben} Zeilen, mehr als die ${HOECHSTENS_JE_TEIL} je Teil. ` +
			"Der Free Tier erlaubt 100000 am Tag fuer das ganze Konto - so passt die Wiederherstellung womoeglich nicht hinein (Abschnitt 14.3).",
	);
}
console.log(
	teile.length === 1
		? "Ein Teil, an einem UTC-Tag einzuspielen."
		: `Je UTC-Tag ein Teil, in dieser Reihenfolge: 1 bis ${teile.length}.`,
);
