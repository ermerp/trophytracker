/**
 * Preisalarm (Stufe 20g, Abschnitt 16.2): ob ein neuer Preis eine Meldung
 * hinter der Glocke ausloest.
 *
 * Reine Logik ohne Datenbank, damit sie ohne D1 getestet wird. Die Preis-
 * Routen der Preislaeufe lesen die Lage (src/db/preisalarm.ts), rufen
 * `alarmPruefen` je Release und haengen das Ergebnis in DENSELBEN Schreib-
 * Batch wie den Preis - die Nebenwirkung gehoert an den Schritt (CLAUDE.md).
 *
 * Drei Ausloeser, je Release und Kanal zu EINER Meldung zusammengefasst,
 * die den tiefsten Preis zeigt (Entscheidung des Nutzers vom 30.10.2026):
 *
 * - **Allzeittief**, je Reihe gerechnet - Haendler und Markt werden nie
 *   verrechnet (Abschnitt 6): Reihe mindestens 30 Tage alt (ab dem ersten
 *   Punkt, in Tagen, nicht in Punkten), mindestens 3 Punkte mit dem neuen,
 *   und mindestens 10 % unter dem bisherigen Tief.
 * - **Median** (Nachtrag 20g-b, Entscheidung vom 19.12.2026), ebenfalls je
 *   Reihe und mit derselben Mindesthistorie: mindestens 25 % UND mindestens
 *   5 EUR unter dem ueblichen Preis, dem zeitgewichteten Median der letzten
 *   30 Tage. Nur beim Unterschreiten: Lag schon der juengste Preis der Reihe
 *   unter der Schwelle, schweigt er. Und er wiederholt sich nicht
 *   (Entscheidung vom 20.12.2026): Gab es im Kanal in den letzten 30 Tagen
 *   eine Meldung, entsteht eine neue nur zu einem Preis unter dem tiefsten
 *   gemeldeten (`tiefsterGemeldeter`).
 * - **Grenze** am Release: meldet beim Unterschreiten und wird erst wieder
 *   scharf, wenn der Preis ueber die Grenze zurueckgeht - oder die Grenze neu
 *   gesetzt wird. Eine neue Grenze ueber dem aktuellen Preis meldet beim
 *   naechsten Lauf (Entscheidung vom 30.10.2026).
 *
 * Die Ausloeser gelten nur, solange keine Meldung offen ist. Eine offene folgt
 * dem Preis des Kanals: Jeder tiefere ersetzt sie, und ist der gemeldete Preis
 * weg, entfaellt sie (Entscheidung vom 06.11.2026, "wenn weg, dann weg") -
 * ausser bei einer Grenz-Meldung, solange der Preis weiter unter der Grenze
 * liegt: Dann stimmt sie noch und zeigt den neuen Preis. Kommt der Preis nach
 * dem Entfallen wieder, meldet er neu (Entscheidung vom 06.11.2026) - das
 * Allzeittief saehe ihn sonst nie: Sein Punkt steht schon in der Reihe. Die
 * Median-Meldung folgt und entfaellt wie das Allzeittief; wieder kommt sie nur
 * an der Bremse vorbei, also tiefer als zuletzt gemeldet.
 */

export type AlarmKanal = "gebraucht" | "store";
export type AlarmReihe = "haendler" | "markt" | "store";
export type AlarmArt = "tief" | "grenze" | "median";

/**
 * Mindesthistorie in Tagen und Punkten (16.2, Entscheidung vom 09.10.2026).
 * Sie gilt fuer Allzeittief und Median. Die Mindesttiefe von 10 % steht als
 * Vergleich in `alarmPruefen`.
 */
export const MINDEST_TAGE = 30;
export const MINDEST_PUNKTE = 3;

/** Ueber so viele Tage rechnet der uebliche Preis (Nachtrag 20g-b). */
export const MEDIAN_TAGE = 30;
/** So weit muss ein Preis mindestens unter dem Median liegen, neben den 25 % (20g-b). */
export const MEDIAN_ABSTAND_CENTS = 500;
/** So lange bremst eine Meldung jede neue Median-Meldung, die nicht tiefer liegt (20.12.2026). */
export const BREMSE_TAGE = 30;

/**
 * So lange steht ein Haken zum Zuruecknehmen im Spieldetail. 15 Tage, weil
 * ein Store-Sale so lange laeuft: 31 von 31 am 06.11.2026 gemessenen 14 oder 15.
 */
export const GESEHEN_TAGE = 15;

/**
 * Der Kanal, der fuer ein Release alarmiert - zur LESEZEIT entschieden, nie
 * gespeichert (Entscheidung vom 11.10.2026): Disc `ja` -> Gebrauchtpreis;
 * `nein` oder "physisch nicht gewuenscht" (verworfener Kauf, 5.3) -> Store;
 * `unbekannt` -> Gebrauchtpreis, sobald eine Gebrauchtreihe besteht, sonst
 * Store. So alarmiert ein Eintrag auf dem einzigen Kanal, den er hat.
 */
export function alarmKanal(disc: string, kaufVerworfen: boolean, hatGebrauchtreihe: boolean): AlarmKanal {
	if (kaufVerworfen || disc === "nein") return "store";
	if (disc === "ja") return "gebraucht";
	return hatGebrauchtreihe ? "gebraucht" : "store";
}

/** Ein Punkt einer Reihe, wie er VOR dem Schreiben des neuen Preises besteht. */
export type Punkt = { preisCents: number; am: string };

/** Eine Meldung, wie sie in der Lage steht. */
export type OffeneMeldung = { id: number; art: AlarmArt; preisCents: number; vorherCents: number; ebayItemId: string | null };

/** Was eine frueher gemeldete Zeile zur Bremse beitraegt: ihr Preis und ihr `aktualisiert_am`. */
export type Gemeldet = { preisCents: number; am: string };

/** Was ueber ein Release vor dem Schreiben bekannt ist. */
export type AlarmLage = {
	releaseId: number;
	disc: string;
	kaufVerworfen: boolean;
	hatGebrauchtreihe: boolean;
	grenzeCents: number | null;
	grenzeAm: string | null;
	/** Bisherige Punkte je Reihe, verworfene Angebote schon herausgenommen. */
	punkte: Partial<Record<AlarmReihe, Punkt[]>>;
	/** Die offene Meldung dieses Kanals, falls es eine gibt. */
	offen: Partial<Record<AlarmKanal, OffeneMeldung>>;
	/**
	 * Die juengste Meldung je Kanal, wenn sie entfallen ist, weil ihr Preis weg
	 * war - nicht quittiert und nicht verworfen. Kommt der Preis wieder, gilt sie.
	 */
	entfallen?: Partial<Record<AlarmKanal, Omit<OffeneMeldung, "ebayItemId">>>;
	/**
	 * Alle Meldungen je Kanal, gleich welcher Art und ob offen, quittiert oder
	 * entfallen - ohne die zu verworfenen Angeboten: Ihr Preis war nie einer.
	 */
	gemeldet: Partial<Record<AlarmKanal, Gemeldet[]>>;
	/** Wann zuletzt eine Grenz-Meldung entstand (gleich welcher Zustand), oder null. */
	letzteGrenzeAm: string | null;
	/**
	 * Traegt schon ein frueherer Store-Punkt eine Produkt-Id (Nachtrag 20j-d)?
	 * Nein heisst: Alle Punkte stammen aus der Zeit vor Migration 0046 - der
	 * Lauf ist der erste nach dem Deploy. Fehlt das Feld, gilt "ja".
	 */
	storeMitProdukt?: boolean;
};

/**
 * Ein neuer Preis aus dem Lauf, je Reihe. `fassung` ist gesetzt, wenn der
 * Store-Preis von einer hoeheren Fassung stammt (Nachtrag 20j-d).
 */
export type NeuerPreis = {
	reihe: AlarmReihe;
	preisCents: number;
	ebayItemId: string | null;
	fassung?: { name: string | null } | null;
};

/** Was zu schreiben ist: eine neue Meldung oder eine tiefere fuer die offene. */
export type AlarmSchreiben = {
	releaseId: number;
	kanal: AlarmKanal;
	art: AlarmArt;
	reihe: AlarmReihe;
	preisCents: number;
	vorherCents: number;
	ebayItemId: string | null;
	/** Der Name der hoeheren Fassung, deren Preis gemeldet wird (20j-d) - sonst null. */
	fassungName: string | null;
	/** Id der offenen Meldung, die tiefer wird - sonst null: neue Meldung. */
	ersetzt: number | null;
};

/** Der gemeldete Preis ist weg: Die offene Meldung mit dieser Id entfaellt. */
export type AlarmEntfaellt = { entfaellt: number };

export type AlarmAusgang = AlarmSchreiben | AlarmEntfaellt;

export const istEntfallen = (a: AlarmAusgang): a is AlarmEntfaellt => "entfaellt" in a;

const REIHEN_JE_KANAL: Record<AlarmKanal, readonly AlarmReihe[]> = {
	gebraucht: ["haendler", "markt"],
	store: ["store"],
};

/** `YYYY-MM-DD HH:MM:SS` (UTC, wie SQLite `datetime('now')`) als Millisekunden. */
const ms = (am: string): number => Date.parse(`${am.replace(" ", "T")}Z`);

/** Der Preis des juengsten Punkts, oder null ohne Punkte. Die Reihenfolge ist egal. */
export function juengsterPreis(punkte: readonly Punkt[]): number | null {
	return punkte.length === 0 ? null : punkte.reduce((a, b) => (b.am >= a.am ? b : a)).preisCents;
}

/**
 * Der uebliche Preis einer Reihe: der zeitgewichtete Median der letzten
 * MEDIAN_TAGE Tage bis `jetzt` (Nachtrag 20g-b).
 *
 * Die Reihe ist eine Treppe - geschrieben wird nur bei Aenderung. Jeder Preis
 * gilt deshalb bis zum naechsten Punkt, der letzte bis `jetzt`, und wiegt so
 * viel, wie er gegolten hat; ein Punkt vor dem Fenster zaehlt mit dem Teil, der
 * hineinragt. Der einfache Median der Punkte woege Tage mit Bewegung schwerer.
 *
 * Der Median ist der erste Preis, aufsteigend, mit mindestens der Haelfte des
 * Gewichts - immer ein Betrag aus den Punkten, nie ein Mittel. Die Punkte
 * muessen nicht sortiert sein. Null, wenn keiner eine Zeitspanne hat.
 */
export function medianPreis(punkte: readonly Punkt[], jetzt: Date): number | null {
	const bis = jetzt.getTime();
	const von = bis - MEDIAN_TAGE * 86_400_000;
	const treppe = punkte.map((p) => ({ preisCents: p.preisCents, ab: ms(p.am) })).sort((a, b) => a.ab - b.ab);
	const stufen: Array<{ preisCents: number; gewicht: number }> = [];
	let summe = 0;
	treppe.forEach((p, i) => {
		const gewicht = Math.min(treppe[i + 1]?.ab ?? bis, bis) - Math.max(p.ab, von);
		if (gewicht <= 0) return;
		stufen.push({ preisCents: p.preisCents, gewicht });
		summe += gewicht;
	});
	stufen.sort((a, b) => a.preisCents - b.preisCents);
	let bisher = 0;
	for (const s of stufen) {
		bisher += s.gewicht;
		if (bisher * 2 >= summe) return s.preisCents;
	}
	return null;
}

/**
 * Liegt der Preis mindestens 25 % und mindestens 5 EUR unter dem Median?
 * Ganzzahlig verglichen: Genau auf der Grenze ist ein Treffer.
 */
const unterMedian = (preisCents: number, median: number): boolean =>
	preisCents * 4 <= median * 3 && median - preisCents >= MEDIAN_ABSTAND_CENTS;

/**
 * Der tiefste Preis, der in den letzten BREMSE_TAGE Tagen gemeldet wurde, oder
 * null: Nichts bremst. Eine neue Median-Meldung muss strikt darunter liegen.
 * Das Alter zaehlt ab der letzten Aenderung der Meldung; genau 30 Tage alt
 * bremst sie nicht mehr. Ausloeser und Anzeige (`/preise`) rechnen beide hiermit.
 */
export function tiefsterGemeldeter(meldungen: readonly Gemeldet[], jetzt: Date): number | null {
	const frisch = meldungen.filter((m) => jetzt.getTime() - ms(m.am) < BREMSE_TAGE * 86_400_000);
	return frisch.length === 0 ? null : Math.min(...frisch.map((m) => m.preisCents));
}

/** Wer bei gleichem Preis die Meldung traegt: was mehr sagt, zuerst. */
const VORRANG: Record<AlarmArt, number> = { tief: 0, median: 1, grenze: 2 };

/**
 * Was die Preise eines Laufs an den Meldungen aendern.
 *
 * `kanal` ist der Kanal des Schritts, der die Preise liefert. Gehoert das
 * Release zum anderen Kanal, meldet dieser Schritt nichts - ein Release mit
 * Disc meldet nicht ueber den Store.
 *
 * `neu` ist alles, was der Lauf im Kanal gefunden hat: Leer heisst "kein
 * Preis mehr da" - das darf nur ein Aufrufer sagen, der wirklich gefragt hat.
 *
 * Gibt null zurueck, wenn nichts zu schreiben ist.
 */
export function alarmPruefen(
	lage: AlarmLage,
	kanal: AlarmKanal,
	neu: readonly NeuerPreis[],
	jetzt: Date,
): AlarmAusgang | null {
	const eigene = neu.filter((n) => REIHEN_JE_KANAL[kanal].includes(n.reihe));
	const offen = lage.offen[kanal];
	const aktuell = eigene.length === 0 ? null : eigene.reduce((a, b) => (b.preisCents < a.preisCents ? b : a));
	if (aktuell === null) return offen ? { entfaellt: offen.id } : null;
	if (alarmKanal(lage.disc, lage.kaufVerworfen, lage.hatGebrauchtreihe) !== kanal) {
		return offen && aktuell.preisCents > offen.preisCents ? { entfaellt: offen.id } : null;
	}

	// Die Bremse gegen wiederholte Median-Meldungen. Sie gilt nur fuer NEUE:
	// Ist eine offen, folgt diese dem Preis, und es entsteht keine zweite.
	const gemeldet = offen ? null : tiefsterGemeldeter(lage.gemeldet[kanal] ?? [], jetzt);
	const gebremst = (preisCents: number) => gemeldet !== null && preisCents >= gemeldet;

	const kandidaten: Omit<AlarmSchreiben, "ersetzt" | "releaseId" | "kanal">[] = [];

	// --- Allzeittief und Median, je Reihe -----------------------------------
	for (const n of eigene) {
		// Einmaliges Abfangen (20j-d): Stammt der Preis von einer hoeheren
		// Fassung und traegt noch kein frueherer Punkt eine Produkt-Id, ist das
		// der erste Lauf nach dem Deploy - die alten Punkte sind die der eigenen
		// Fassung, und ein Sale der teureren waere weder Allzeittief noch
		// guenstiger als ueblich, sondern ein Wechsel der Reihe. Ab dem zweiten
		// Lauf normal. Die Grenze gilt.
		if (n.fassung && lage.storeMitProdukt === false) continue;
		const bisher = lage.punkte[n.reihe] ?? [];
		if (bisher.length + 1 < MINDEST_PUNKTE) continue;
		const erster = Math.min(...bisher.map((p) => ms(p.am)));
		if (jetzt.getTime() - erster < MINDEST_TAGE * 86_400_000) continue;
		const treffer = (art: AlarmArt, vorherCents: number) =>
			kandidaten.push({
				art,
				reihe: n.reihe,
				preisCents: n.preisCents,
				vorherCents,
				ebayItemId: n.ebayItemId,
				fassungName: n.fassung?.name ?? null,
			});
		const tief = Math.min(...bisher.map((p) => p.preisCents));
		// Mindesttiefe: mindestens 10 % unter dem bisherigen Tief (16.2,
		// Entscheidung vom 09.10.2026). Ganzzahlig verglichen: 10 % genau ist
		// ein Treffer.
		if (n.preisCents * 10 <= tief * 9) treffer("tief", tief);
		// Median: nur beim Unterschreiten. Der juengste Preis wird gegen
		// denselben Median gehalten, mit beiden Bedingungen zusammen.
		const median = medianPreis(bisher, jetzt);
		if (median === null || !unterMedian(n.preisCents, median)) continue;
		// Gebremst faellt er hier weg, bevor der Vorrang entscheidet: Er darf
		// weder Tief noch Grenze verdecken.
		if (!unterMedian(juengsterPreis(bisher)!, median) && !gebremst(n.preisCents)) treffer("median", median);
	}

	// --- Grenze, ueber den tiefsten Preis des Kanals -----------------------
	const grenze = lage.grenzeCents;
	if (grenze !== null) {
		const tiefster = aktuell;
		if (tiefster.preisCents < grenze) {
			// Der tiefste juengste Punkt VOR diesem Lauf: Lag er auf oder ueber
			// der Grenze, ist das hier ein Unterschreiten.
			const juengste = REIHEN_JE_KANAL[kanal].flatMap((r) => {
				const p = juengsterPreis(lage.punkte[r] ?? []);
				return p === null ? [] : [p];
			});
			const vorherDarueber = juengste.length > 0 && Math.min(...juengste) >= grenze;
			// Seit die Grenze gilt, noch keine Grenz-Meldung: Die Grenze ist neu
			// gesetzt und damit scharf, auch wenn der Preis schon darunter lag.
			const neuGesetzt = lage.letzteGrenzeAm === null || (lage.grenzeAm !== null && lage.letzteGrenzeAm < lage.grenzeAm);
			if (vorherDarueber || neuGesetzt) {
				kandidaten.push({
					art: "grenze",
					reihe: tiefster.reihe,
					preisCents: tiefster.preisCents,
					vorherCents: grenze,
					ebayItemId: tiefster.ebayItemId,
					fassungName: tiefster.fassung?.name ?? null,
				});
			}
		}
	}

	// Der tiefste Preis traegt die Meldung; bei Gleichstand das Allzeittief vor
	// dem Median vor der Grenze: "unter deiner Grenze" sagt am wenigsten.
	const wahl =
		kandidaten.length === 0
			? null
			: kandidaten.reduce((a, b) =>
					b.preisCents < a.preisCents || (b.preisCents === a.preisCents && VORRANG[b.art] < VORRANG[a.art]) ? b : a,
				);

	const aufAktuell = (art: AlarmArt, vorherCents: number, ersetzt: number | null): AlarmSchreiben => ({
		art,
		reihe: aktuell.reihe,
		preisCents: aktuell.preisCents,
		vorherCents,
		ebayItemId: aktuell.ebayItemId,
		fassungName: aktuell.fassung?.name ?? null,
		releaseId: lage.releaseId,
		kanal,
		ersetzt,
	});

	if (!offen) {
		if (wahl) return { ...wahl, releaseId: lage.releaseId, kanal, ersetzt: null };
		// Der entfallene Preis ist wieder da.
		const alt = lage.entfallen?.[kanal];
		if (!alt || (alt.art === "median" && gebremst(aktuell.preisCents))) return null;
		const wieder = alt.art === "grenze" ? grenze !== null && aktuell.preisCents < grenze : aktuell.preisCents <= alt.preisCents;
		return wieder ? aufAktuell(alt.art, alt.art === "grenze" ? grenze! : alt.vorherCents, null) : null;
	}

	// Hoechstens eine offene Meldung, und sie folgt dem Preis.
	const folgen = (art: AlarmArt, vorherCents: number) => aufAktuell(art, vorherCents, offen.id);
	if (aktuell.preisCents === offen.preisCents) {
		// Gleicher Preis, anderes Angebot: Das Verwerfen (20h) trifft die Meldung
		// ueber die Angebots-Id, sie muss also die des Angebots sein, das noch da ist.
		return aktuell.ebayItemId === offen.ebayItemId ? null : folgen(offen.art, offen.vorherCents);
	}
	if (aktuell.preisCents < offen.preisCents) {
		// Ob der neue Preis selbst ausgeloest haette, spielt keine Rolle: Auch
		// fuenf Prozent tiefer ist der bessere Preis.
		return wahl?.preisCents === aktuell.preisCents ? { ...wahl, releaseId: lage.releaseId, kanal, ersetzt: offen.id } : folgen(offen.art, offen.vorherCents);
	}
	if (offen.art === "grenze" && grenze !== null && aktuell.preisCents < grenze) return folgen("grenze", grenze);
	return { entfaellt: offen.id };
}
