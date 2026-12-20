import { juengsterPreis, medianPreis, type AlarmReihe, type Punkt } from "./preisalarm";

/**
 * Vom Rohpunkt zum Preisverlauf des Spieldetails: verdichtet fuers Diagramm,
 * unverdichtet fuer den automatischen Wert im Feld "Preisalarm unter" (f2l).
 *
 * Beides kommt aus EINER Abfrage (`ROHPUNKTE_SQL`, src/db/preise.ts). Gerechnet
 * wird hier und nicht in SQL, weil die Verdichtung genau ein `MAX` vertraegt
 * (CLAUDE.md: nackte Spalten neben einem Aggregat) und das Tief ein zweites
 * waere. Es sind die Punkte eines einzigen Release.
 */

/** Ein Punkt, wie er in `price_snapshot` steht - aelteste je Reihe zuerst geliefert. */
export type Rohpunkt = {
	reihe: AlarmReihe;
	stand: string;
	preisCents: number;
	quelle: string;
	/** Name der hoeheren Store-Fassung, deren Preis der Punkt ist (20j-d) - sonst null. */
	fassung: string | null;
	/** Tag oder Montag der Woche; je Reihe und Eimer bleibt ein Punkt im Diagramm. */
	eimer: string;
	/**
	 * 1: Altpunkt ohne Angebots-Id, der nur ueber den Preis eines verworfenen
	 * Angebots getroffen ist. Das Diagramm laesst ihn weg, der Ausloeser nicht.
	 */
	nurPreisgleich: number;
};

/** Ein verdichteter Punkt: der LETZTE Stand seines Eimers, nicht dessen Tief. */
export type PreisPunkt = Omit<Rohpunkt, "eimer" | "nurPreisgleich">;

/** Was der Ausloeser (`alarmPruefen`) ueber eine Reihe weiss. */
export type ReihenLage = {
	reihe: AlarmReihe;
	tiefCents: number;
	ersterAm: string;
	anzahl: number;
	/** Der uebliche Preis: zeitgewichteter Median der letzten 30 Tage (20g-b); null ohne Zeitspanne. */
	medianCents: number | null;
	/** Der Preis des juengsten Punkts - liegt er schon unter der Schwelle, schweigt der Median. */
	juengsterCents: number;
};

/**
 * Das Diagramm ist eine Treppe (Entscheidung des Nutzers vom 11.10.2026):
 * Geschrieben wird nur bei Aenderung, dazwischen gilt der alte Preis. Deshalb
 * bleibt je Eimer der letzte Punkt, nicht der tiefste.
 */
export function verdichten(punkte: readonly Rohpunkt[]): PreisPunkt[] {
	const letzte = new Map<string, PreisPunkt>();
	for (const { eimer, nurPreisgleich, ...punkt } of punkte) {
		if (nurPreisgleich) continue;
		letzte.set(`${punkt.reihe} ${eimer}`, punkt);
	}
	return [...letzte.values()];
}

/**
 * Tief, Beginn, Zahl der Punkte, ueblicher und juengster Preis je Reihe, aus
 * ALLEN Punkten, die auch die Lage des Ausloesers zaehlt (`lageAnweisungen`,
 * src/db/preisalarm.ts). `jetzt` ist die Uhr des Servers, bis zu der der
 * letzte Preis gilt.
 */
export function reihenLagen(punkte: readonly Rohpunkt[], jetzt: Date): ReihenLage[] {
	const reihen = new Map<AlarmReihe, Punkt[]>();
	for (const p of punkte) {
		const punkt = { preisCents: p.preisCents, am: p.stand };
		const schon = reihen.get(p.reihe);
		if (schon) schon.push(punkt);
		else reihen.set(p.reihe, [punkt]);
	}
	return [...reihen].map(([reihe, eigene]) => ({
		reihe,
		tiefCents: Math.min(...eigene.map((p) => p.preisCents)),
		ersterAm: eigene.reduce((a, b) => (b.am < a.am ? b : a)).am,
		anzahl: eigene.length,
		medianCents: medianPreis(eigene, jetzt),
		juengsterCents: juengsterPreis(eigene)!,
	}));
}
