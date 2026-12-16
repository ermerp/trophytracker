/**
 * Aenderungsprotokoll je Spiel (Abschnitt 8.5, Stufe 16).
 *
 * Jede Zeile in game_event sagt, wer wann was geschrieben hat. Die Quelle
 * macht "Fremddaten und eigene Bewertung nie vermischen" sichtbar: Ein
 * Status von 'sync' ist eine Vorbelegung, einer von 'nutzer' eine
 * Entscheidung. Geschrieben wird ausschliesslich in src/db/ - dieses Modul
 * haelt die Werte und den Satz fuer die Oberflaeche, der zur Lesezeit
 * gebildet und nie gespeichert wird.
 */
export const EREIGNIS_QUELLEN = ["nutzer", "sync", "igdb", "import", "feed", "migration"] as const;
export type EreignisQuelle = (typeof EREIGNIS_QUELLEN)[number];

export function istEreignisQuelle(wert: unknown): wert is EreignisQuelle {
	return typeof wert === "string" && (EREIGNIS_QUELLEN as readonly string[]).includes(wert);
}

/**
 * Die Ereignisarten. Kein CHECK in der Datenbank - Stufe 17 (Scan), 18
 * (Cron) und 20 (Feed) haengen hier neue an. Ein Test haelt fest, dass
 * jede Art einen Satz hat.
 */
export const EREIGNIS_ARTEN = [
	"liste_neu",
	"zugeordnet",
	"zuordnung_geloest",
	"spiel_angelegt",
	"spiel_umbenannt",
	"spiel_geloescht",
	"release_angelegt",
	"release_abgetrennt",
	"release_geloescht",
	"release_geaendert",
	"disc_fassung_belegt",
	"status_geaendert",
	"bewertung_geaendert",
	"status_vorbelegt",
	"pruefliste_eingereiht",
	"pruefliste_entschieden",
	"liste_eintrag_angelegt",
	"liste_eintrag_geaendert",
	"liste_eintrag_erledigt",
	"liste_eintrag_geloescht",
	"exemplar_angelegt",
	"exemplar_geaendert",
	"exemplar_geloescht",
	"berechtigung_angelegt",
	"berechtigung_geloescht",
	"berechtigung_geaendert",
	"igdb_verknuepft",
	"igdb_geloest",
	"igdb_abgelehnt",
	"erschienen",
	"angebot_verworfen",
	"kauf_ausgeblendet",
	"ohne_besitz_vermerkt",
	"ohne_besitz_entfernt",
	"plattform_umgestellt",
	"hintergrund_geaendert",
] as const;
export type EreignisArt = (typeof EREIGNIS_ARTEN)[number];

/** Eine Zeile aus game_event, wie das Repository sie liefert. */
export type Ereignis = {
	id: number;
	occurred_at: string;
	source: EreignisQuelle;
	game_id: number | null;
	release_id: number | null;
	label: string;
	kind: EreignisArt;
	field: string | null;
	old_value: string | null;
	new_value: string | null;
	detail: string | null;
};

/** Quelle eines Listeneintrags aus seiner Herkunft: nur der Import ist keine Handlung von Hand. */
export function quelleAusHerkunft(origin: string): EreignisQuelle {
	return origin === "import" ? "import" : "nutzer";
}

/** Quelle einer Zuordnung: 'automatisch' kommt vom Sync (7.2) bzw. von IGDB (7.6). */
export function quelleAusMatch(source: "automatisch" | "manuell", automatik: "sync" | "igdb"): EreignisQuelle {
	return source === "automatisch" ? automatik : "nutzer";
}

const STATUS: Record<string, string> = {
	nicht_gespielt: "nicht gespielt",
	am_spielen: "am Spielen",
	pausiert: "pausiert",
	durchgespielt: "durchgespielt",
	komplettiert: "komplettiert",
	abgebrochen: "abgebrochen",
	unentschieden: "unentschieden",
};

const LISTE: Record<string, string> = {
	wunsch: "Wunschliste",
	todo: "To-Do",
	backlog: "Backlog",
	kauf: "Kaufliste",
};

const PLAN_STATUS: Record<string, string> = { offen: "offen", erledigt: "erledigt", verworfen: "verworfen" };

const AKTION: Record<string, string> = {
	durchgespielt: "durchgespielt",
	abgebrochen: "abgebrochen",
	auf_todo: "auf To-Do",
	ins_backlog: "ins Backlog",
	unveraendert: "unverändert gelassen",
	ueberspringen: "übersprungen",
};

const GRUND: Record<string, string> = {
	erstimport: "erstmals zu prüfen",
	neue_trophaeen: "du hast weitergespielt",
	dlc_erweitert: "neue DLC-Trophäen erschienen",
};

/** Plattformen im Satz, wie die Oberflaeche sie schreibt. */
const PLATTFORM: Record<string, string> = { PSVITA: "Vita" };

const RELEASE_FELD: Record<string, string> = {
	physical_release_status: "Disc-Fassung",
	physical_release_region: "Region der Disc-Fassung",
	psn_product_id: "PSN-Produkt-Id",
	preis_grenze_cents: "Preisalarm unter",
};

/** Cent als Euro, wie in der Oberflaeche ("12,50 €"); leer bleibt leer. */
const euroText = (cents: string | null): string | null =>
	cents === null || cents === "" ? null : `${(Number(cents) / 100).toFixed(2).replace(".", ",")} €`;

const BEWERTUNG_FELD: Record<string, string> = {
	rating: "Bewertung",
	notes: "Notiz",
	started_at: "Begonnen",
	finished_at: "Beendet",
};

/** Anlass eines Listeneintrags (plan_entry.origin oder ein Kopplungsgrund), im detail. */
const ANLASS: Record<string, string> = {
	luecke: "aus Lücke",
	wunsch: "aus Wunsch",
	manuell: "von Hand",
	import: "aus Import",
	triage: "aus Prüfliste",
	kopplung: "über die Bewertung",
	besitz: "durch Erfassen",
	nur_digital: "Disc-Fassung „nein“ – nur digital",
	scan: "per Barcode",
	psn: "von PSN erkannt",
	kauf: "durch erledigten Kauf",
	psn_kauf: "aus einem PSN-Kauf",
	psn_kauf_zurueck: "Vermerk eines PSN-Kaufs zurückgenommen",
};

const EXEMPLAR_FELD: Record<string, string> = {
	ean: "EAN",
	condition: "Zustand",
	has_manual: "Anleitung",
	purchase_date: "Kaufdatum",
	purchase_price_cents: "Kaufpreis in Cent",
	notes: "Notiz",
};

const DIGITALE_QUELLE: Record<string, string> = {
	kauf: "Kauf",
	plus: "PS Plus",
	trial: "Testversion",
	sonstiges: "Sonstiges",
};

const EINTRAG_FELD: Record<string, string> = {
	kind: "Liste",
	status: "Status",
	is_favorite: "Favorit",
	note: "Notiz",
	title_raw: "Titel",
	ziel: "Ziel",
};

/** Fehlende Werte heissen "leer", nie "null" oder "-"; `fehlt` nennt ein treffenderes Wort. */
const wert = (w: string | null, woerter?: Record<string, string>, fehlt = "leer"): string =>
	w === null || w === "" ? fehlt : (woerter?.[w] ?? w);

const uebergang = (e: Ereignis, woerter?: Record<string, string>, fehlt?: string): string =>
	`${wert(e.old_value, woerter, fehlt)} → ${wert(e.new_value, woerter, fehlt)}`;

const mitDetail = (satz: string, detail: string | null): string => (detail ? `${satz} (${detail})` : satz);

const mitAnlass = (satz: string, detail: string | null): string => mitDetail(satz, detail ? (ANLASS[detail] ?? detail) : null);

/**
 * Der Satz zu einem Ereignis, ohne Titel - den zeigt die Oberflaeche
 * daneben. Aus kind, field, old_value, new_value und detail gebildet.
 */
export function beschreibeEreignis(e: Ereignis): string {
	switch (e.kind) {
		case "liste_neu":
			return "Trophäenliste erstmals gesehen";
		case "zugeordnet":
			// Ein gespielter Titel (Nachtrag 18o-b): `detail='spielzeit'`,
			// Sonys Name mit Plattform in `new_value`. Sonst eine Trophaeenliste
			// mit ihrem Rohtitel im `detail`.
			if (e.detail === "spielzeit") return `Spielzeit von PSN zugeordnet: ${wert(e.new_value)}`;
			return mitDetail("Trophäenliste zugeordnet", e.detail);
		case "zuordnung_geloest":
			return mitDetail("Zuordnung der Trophäenliste gelöst", e.detail);
		case "spiel_angelegt":
			return mitDetail("Spiel angelegt", e.detail);
		case "spiel_umbenannt":
			return `Titel: ${uebergang(e)}`;
		case "spiel_geloescht":
			return mitDetail("Spiel gelöscht", e.detail);
		case "release_angelegt":
			return mitDetail(e.new_value ? `Release angelegt: ${e.new_value}` : "Release angelegt", e.detail);
		case "release_abgetrennt":
			return mitDetail("Release als eigenes Spiel abgetrennt", e.detail);
		case "release_geloescht":
			return mitDetail("Release gelöscht", e.detail);
		case "release_geaendert":
			// Die Grenze des Preisalarms (Stufe 20g) steht in Cent und wird als
			// Euro gelesen - gespeichert bleibt die Zahl.
			// "Nicht im Store" (Nachtrag 20j-c-b): Die Werte sind Zeitpunkte -
			// gelesen wird nur, ob der Vermerk kam oder ging. `detail='adresse'`:
			// Er fiel, weil eine Store-Adresse eingetragen wurde.
			if (e.field === "store_nicht_im_store_am") {
				if (e.new_value !== null && e.new_value !== "") return "Als nicht im Store vermerkt";
				return e.detail === "adresse"
					? "Vermerk „nicht im Store“ zurückgenommen (Store-Adresse eingetragen)"
					: "Vermerk „nicht im Store“ zurückgenommen";
			}
			// Vermerk "geschnitten" (Nachtrag f2f): zweiwertig, "1" gesetzt, "0"
			// zurueckgenommen - der Satz nennt nie "ungeschnitten".
			if (e.field === "geschnitten") {
				return e.new_value === "1" ? "Als geschnitten vermerkt" : "Vermerk „geschnitten“ zurückgenommen";
			}
			if (e.field === "preis_grenze_cents") {
				return `${RELEASE_FELD.preis_grenze_cents}: ${wert(euroText(e.old_value))} → ${wert(euroText(e.new_value))}`;
			}
			return `${wert(e.field, RELEASE_FELD)}: ${uebergang(e)}`;
		case "disc_fassung_belegt":
			return mitDetail("Disc-Fassung belegt: unbekannt → ja", e.detail);
		case "status_geaendert":
			return mitDetail(`Status: ${uebergang(e, STATUS)}`, e.detail);
		case "bewertung_geaendert":
			return `${wert(e.field, BEWERTUNG_FELD)}: ${uebergang(e)}`;
		case "status_vorbelegt":
			return `Status vorbelegt: ${wert(e.new_value, STATUS)}`;
		case "pruefliste_eingereiht":
			return mitDetail(`In die Prüfliste: ${wert(e.field, GRUND)}`, e.detail);
		case "pruefliste_entschieden":
			return `Prüfliste: ${wert(e.field, AKTION)}`;
		case "liste_eintrag_angelegt":
			if (e.new_value === "verworfen") return mitAnlass(`${wert(e.field, LISTE)}: nicht vorgesehen`, e.detail);
			return mitAnlass(`Auf ${wert(e.field, LISTE)} gesetzt`, e.detail);
		case "liste_eintrag_geaendert":
			if (e.field === "kind") return mitAnlass(`Umgehängt: ${uebergang(e, LISTE)}`, e.detail);
			if (e.field === "status") return mitAnlass(`Listeneintrag: ${uebergang(e, PLAN_STATUS)}`, e.detail);
			if (e.field === "ziel") return "Listeneintrag hierher umgehängt";
			return `Listeneintrag – ${wert(e.field, EINTRAG_FELD)}: ${uebergang(e)}`;
		case "liste_eintrag_erledigt":
			return mitAnlass(`${wert(e.field, LISTE)}: erledigt`, e.detail);
		case "liste_eintrag_geloescht":
			return `Von ${wert(e.field, LISTE)} entfernt`;
		case "exemplar_angelegt":
			return mitAnlass(e.new_value ? `Disc erfasst, Zustand ${e.new_value}` : "Disc erfasst", e.detail);
		case "exemplar_geaendert":
			// Anlass `scan` (Nachtrag f2a): der Scanner hat den Code an eine Disc ohne Code gehaengt.
			// Fehlt der Code, heisst es "ohne Code" (Nachtrag f2i) - das ist kein Mangel (Abschnitt 9).
			return mitAnlass(`Disc – ${wert(e.field, EXEMPLAR_FELD)}: ${uebergang(e, undefined, e.field === "ean" ? "ohne Code" : "leer")}`, e.detail);
		case "exemplar_geloescht":
			return mitDetail("Disc entfernt", e.detail);
		case "berechtigung_angelegt":
			return mitAnlass(`Digitale Berechtigung erfasst: ${wert(e.new_value, DIGITALE_QUELLE)}`, e.detail);
		case "berechtigung_geloescht":
			// Der Anlass steht hier, seit PSN Berechtigungen selbst entfernt:
			// Ein PS+-Titel, der aus dem Katalog faellt, ist kein Handgriff
			// des Nutzers (7.7, Stufe 18c).
			return mitAnlass(`Digitale Berechtigung entfernt: ${wert(e.old_value, DIGITALE_QUELLE)}`, e.detail);
		/**
		 * Cross-Gen-Kauf (Nachtrag f1o, 7.7): Der Kauf deckt eine weitere
		 * Plattform ab. Die Richtung steht in den Werten wie bei
		 * `angebot_verworfen` - gesetzt wird heute nur vom Wochenlauf.
		 */
		case "berechtigung_geaendert":
			if (e.field === "auch_plattform") {
				return e.new_value === null || e.new_value === ""
					? mitAnlass(`Kauf gilt nicht mehr auch für ${wert(e.old_value)}`, e.detail)
					: mitAnlass(`Kauf gilt auch für ${e.new_value}`, e.detail);
			}
			// Die Ablehnung allein (f1o) - steht nur da, wenn sich `auch_plattform` nicht mitaendert.
			if (e.field === "auch_plattform_nein") {
				return e.new_value === null || e.new_value === ""
					? `Ablehnung „gilt nicht für ${wert(e.old_value)}" zurückgenommen`
					: `Kauf gilt nicht für ${e.new_value}`;
			}
			return `Digitale Berechtigung – ${wert(e.field)}: ${uebergang(e)}`;
		case "igdb_verknuepft":
			return mitDetail("Mit IGDB verknüpft", e.detail);
		case "igdb_geloest":
			return mitDetail("IGDB-Verknüpfung gelöst", e.detail);
		case "igdb_abgelehnt":
			return "Als „gibt es bei IGDB nicht“ vermerkt";
		case "erschienen":
			return "Erschienen (war angekündigt)";
		/**
		 * Angebotskorrektur (Stufe 20h). EINE Art fuer beide Richtungen, und
		 * die Richtung steht in den Werten: Das Verwerfen nennt das Angebot
		 * als `new_value`, die Ruecknahme als `old_value` - dieselbe Form wie
		 * bei jedem Uebergang, nur dass die eine Seite leer ist.
		 */
		case "angebot_verworfen":
			return e.new_value === null
				? mitDetail(`Verworfenes Angebot zurückgenommen: ${wert(e.old_value)}`, e.detail)
				: mitDetail(`Angebot verworfen: ${wert(e.new_value)}`, e.detail);
		/**
		 * Kaeufe ohne Spiel (Stufe 18t-b): ausblenden und zurueckholen. Wie
		 * beim Angebot EINE Art fuer beide Richtungen; die Richtung steht in
		 * den Werten. Das Ereignis haengt an keinem Spiel - der Kauf hat
		 * keines, sonst stuende er nicht in der Liste -, das Label nennt Sonys
		 * Rohnamen mit Plattform.
		 */
		case "kauf_ausgeblendet":
			return e.new_value === null ? "Ausgeblendeten Kauf ohne Spiel zurückgeholt" : "Kauf ohne Spiel ausgeblendet";
		/**
		 * Vermerk "Gespielt ohne Besitz" (Nachtrag f1u, Abschnitt 3): eine
		 * Aussage des Nutzers ueber den Besitz, ohne Grund. Der Zeitpunkt des
		 * Vermerks steht im Wert (`new_value` beim Vermerken, `old_value`
		 * beim Entfernen) - der Satz braucht ihn nicht.
		 */
		case "ohne_besitz_vermerkt":
			return "Als „gespielt ohne Besitz“ vermerkt";
		case "ohne_besitz_entfernt":
			return "Vermerk „gespielt ohne Besitz“ entfernt";
		/**
		 * Plattform umstellen (Nachtrag f1z, 7.2): Die Bewertung zieht samt
		 * Trophaeenliste auf das Release einer anderen Plattform desselben
		 * Spiels. Je ein Ereignis am alten und am Ziel-Release, beide mit
		 * demselben Satz - die Werte sind die Plattformen, `release.platform`
		 * selbst aendert sich nie. `detail='Rückgängig'` beim Zuruecknehmen.
		 */
		case "plattform_umgestellt":
			return mitDetail(`Plattform umgestellt: ${uebergang(e, PLATTFORM)}`, e.detail);
		/**
		 * Hintergrundbild (Nachtrag f2l, 7.6): die neue Wahl steht in
		 * `new_value`, die gewaehlte `image_id` im `detail` - sie sagt dem Leser
		 * nichts und steht deshalb nicht im Satz.
		 */
		case "hintergrund_geaendert":
			if (e.new_value === "nutzer") return "Eigenes Hintergrundbild gewählt";
			return e.new_value === "keines" ? "Hintergrundbild abgeschaltet" : "Hintergrundbild wieder automatisch";
	}
}

// --- Buendel: ein Vorgang, eine Zeile (Nachtrag f1c) ---------------------------

/**
 * Wie weit zwei Ereignisse eines Vorgangs auseinanderliegen duerfen. Ein
 * Vorgang - etwa "Wunsch hinzufuegen" mit einem IGDB-Treffer - schreibt in
 * einem Aufruf. Gemessen am 27.11.2026 an den letzten 200 Ereignissen des
 * Nutzers: von 109 benachbarten Paaren desselben Spiels 85 in derselben
 * Sekunde, 6 eine Sekunde auseinander; ab zwei Sekunden einzelne Handgriffe.
 * Zehn Sekunden, der erste Entwurf, verschluckten ein "Rueckgaengig" im
 * Vorgang davor.
 */
export const BUENDEL_SEKUNDEN = 1;

const sekunden = (zeitpunkt: string): number => Date.parse(`${zeitpunkt.replace(" ", "T")}Z`) / 1000;

/**
 * Gehoeren zwei benachbarte Ereignisse zu einem Vorgang? Dasselbe Spiel,
 * dieselbe Quelle, hoechstens BUENDEL_SEKUNDEN auseinander. Ohne Spiel wird
 * nie gebuendelt - dann gibt es nichts, was die Zeilen zusammenhielte.
 */
export function gehoertDazu(a: Ereignis, b: Ereignis, optionen: BuendelOptionen = {}): boolean {
	const nah = a.source === b.source && Math.abs(sekunden(a.occurred_at) - sekunden(b.occurred_at)) <= BUENDEL_SEKUNDEN;
	if (optionen.kaeufe && istKaufBuendel(a, b)) return nah;
	return a.game_id !== null && a.game_id === b.game_id && nah;
}

/**
 * Wie gebuendelt wird. `kaeufe` (Stufe 18t-b, nur der Dashboard-Feed): Ein
 * Ausblenden oder Zurueckholen mehrerer Kaeufe ohne Spiel schreibt je Kauf
 * ein Ereignis ohne Spiel - im Feed waere das eine Zeile je Kauf, und 40
 * Apps auf einmal verdraengten alles andere. Dort wird es EINE Zeile. Das
 * Aenderungsprotokoll buendelt ohne diese Option und behaelt jede Zeile
 * (CLAUDE.md: wer den Feed erweitert, erweitert nicht das Protokoll).
 */
export type BuendelOptionen = { kaeufe?: boolean };

/** Zwei `kauf_ausgeblendet` derselben Richtung - die Richtung steht im gesetzten Wert. */
function istKaufBuendel(a: Ereignis, b: Ereignis): boolean {
	return a.kind === "kauf_ausgeblendet" && b.kind === "kauf_ausgeblendet" && (a.new_value === null) === (b.new_value === null);
}

/**
 * Aufeinanderfolgende Ereignisse eines Vorgangs zu Buendeln (Nachtrag f1c,
 * Wunsch des Nutzers vom 27.11.2026: vier Zeilen fuer einen neuen Wunsch sind
 * zu viel). Nur zur Lesezeit - gespeichert bleibt jeder Schritt, weil jeder
 * Schreibpfad sich selbst protokolliert (8.5). Die Reihenfolge bleibt die der
 * Eingabe; ein anderes Spiel dazwischen trennt.
 */
export function buendele(ereignisse: readonly Ereignis[], optionen: BuendelOptionen = {}): Ereignis[][] {
	const buendel: Ereignis[][] = [];
	for (const e of ereignisse) {
		const letztes = buendel.at(-1);
		if (letztes && gehoertDazu(letztes[letztes.length - 1], e, optionen)) letztes.push(e);
		else buendel.push([e]);
	}
	return buendel;
}


/** Was die Zeile traegt, wenn mehrere Schritte zusammenkommen: das Erfassen und die Listen zuerst. */
const VORRANG: readonly EreignisArt[] = [
	"exemplar_angelegt",
	"berechtigung_angelegt",
	// Ein Rueckgaengig entfernt die Disc und oeffnet die Listen wieder - die Zeile traegt "Disc entfernt".
	"exemplar_geloescht",
	"berechtigung_geloescht",
	"liste_eintrag_angelegt",
	"liste_eintrag_geloescht",
	"status_geaendert",
	"bewertung_geaendert",
];
/** Was fast immer nur Mittel zum Zweck ist - es steht hinten, im Zusatz. */
const NEBENBEI: readonly EreignisArt[] = ["release_angelegt", "igdb_verknuepft", "spiel_angelegt"];

function rang(art: EreignisArt): number {
	const vorn = VORRANG.indexOf(art);
	if (vorn >= 0) return vorn;
	const hinten = NEBENBEI.indexOf(art);
	return hinten >= 0 ? 100 + hinten : 50;
}

/** Die Teile ohne Doppel und ohne den Hauptsatz selbst; null, wenn nichts bleibt. */
function zusatzAus(teile: readonly string[], haupt: string): string | null {
	const rest = [...new Set(teile)].filter((t) => t !== haupt);
	return rest.length > 0 ? rest.join(" · ") : null;
}

export type Buendel = {
	/** Das Ereignis, dessen Satz die Zeile traegt. */
	haupt: Ereignis;
	/** Die kleinste Id - darauf setzt die naechste Seite an (Keyset `vor`). */
	id: number;
	ids: number[];
	/** Der juengste Zeitpunkt im Buendel - danach mischt der Feed gegen die Trophaeen. */
	zuletzt: string;
	/** Titel mit Plattform, wenn ein Schritt des Buendels sie kennt. */
	titel: string;
	text: string;
	/** Die uebrigen Schritte, knapp; null bei einem einzelnen Ereignis. */
	zusatz: string | null;
};

/**
 * Der Satz eines Buendels: der wichtigste Schritt, dahinter knapp die
 * uebrigen. "Auf Wunschliste gesetzt (von Hand)" mit dem Zusatz "neu angelegt
 * aus IGDB" statt vier Zeilen - Spiel, IGDB-Verknuepfung und Release sind bei
 * einem neuen Spiel ein Schritt.
 */
export function beschreibeBuendel(buendel: readonly Ereignis[]): Buendel {
	if (buendel.length > 1 && buendel.every((e) => e.kind === "kauf_ausgeblendet")) return kaufBuendel(buendel);
	const haupt = [...buendel].sort((a, b) => rang(a.kind) - rang(b.kind) || b.id - a.id)[0];
	const uebrige = buendel.filter((e) => e !== haupt).sort((a, b) => a.id - b.id);
	const arten = new Set(uebrige.map((e) => e.kind));
	const teile: string[] = [];
	if (arten.has("spiel_angelegt")) {
		teile.push(arten.has("igdb_verknuepft") || haupt.kind === "igdb_verknuepft" ? "neu angelegt aus IGDB" : "neu angelegt");
	}
	for (const e of uebrige) {
		if (e.kind === "spiel_angelegt") continue;
		if (arten.has("spiel_angelegt") && (e.kind === "igdb_verknuepft" || e.kind === "release_angelegt")) continue;
		if (e.kind === "release_angelegt") teile.push(e.new_value ? `Release ${e.new_value} angelegt` : "Release angelegt");
		else if (e.kind === "igdb_verknuepft") teile.push("mit IGDB verknüpft");
		else teile.push(beschreibeEreignis(e));
	}
	const titel = haupt.release_id !== null ? haupt.label : (buendel.find((e) => e.release_id !== null)?.label ?? haupt.label);
	const ids = buendel.map((e) => e.id);
	return {
		haupt,
		id: Math.min(...ids),
		ids,
		zuletzt: buendel.reduce((z, e) => (e.occurred_at > z ? e.occurred_at : z), buendel[0].occurred_at),
		titel,
		text: beschreibeEreignis(haupt),
		zusatz: zusatzAus(teile, beschreibeEreignis(haupt)),
	};
}

/**
 * Mehrere Kaeufe ohne Spiel, auf einmal aus- oder eingeblendet (Stufe 18t-b,
 * nur mit `kaeufe` gebuendelt): "40 Käufe ohne Spiel ausgeblendet", die
 * ersten Titel im Zusatz. Gezaehlt wird, was im Buendel steht - der Feed
 * liest hoechstens `feedEreignisse(anzahl)` Ereignisse, ein groesseres
 * Ausblenden zaehlt dort also nur bis zu dieser Grenze.
 */
const KAUF_TITEL_IM_ZUSATZ = 3;

function kaufBuendel(buendel: readonly Ereignis[]): Buendel {
	const haupt = [...buendel].sort((a, b) => b.id - a.id)[0];
	const ids = buendel.map((e) => e.id);
	const n = buendel.length;
	const titel = [...buendel].sort((a, b) => a.id - b.id).map((e) => e.label);
	const rest = n - KAUF_TITEL_IM_ZUSATZ;
	return {
		haupt,
		id: Math.min(...ids),
		ids,
		zuletzt: buendel.reduce((z, e) => (e.occurred_at > z ? e.occurred_at : z), buendel[0].occurred_at),
		titel: "Käufe ohne Spiel",
		text: haupt.new_value === null ? `${n} ausgeblendete Käufe ohne Spiel zurückgeholt` : `${n} Käufe ohne Spiel ausgeblendet`,
		zusatz: titel.slice(0, KAUF_TITEL_IM_ZUSATZ).join(" · ") + (rest > 0 ? ` · und ${rest} weitere` : ""),
	};
}

/**
 * Feed-Zeilen aus erspielten Trophaeen (Stufe 19b, 8.5).
 *
 * Eine EIGENE Liste neben EREIGNIS_ARTEN, und das ist Absicht: Was nie in
 * `game_event` geschrieben wird, gehoert nicht in die Liste dessen, was dort
 * stehen darf. Eine erspielte Trophaee ist kein Schreibvorgang - niemand hat
 * etwas geschrieben -, also liest der Feed sie direkt aus `trophy` und mischt
 * sie zur Lesezeit unter die Ereignisse (Entscheidung des Nutzers vom
 * 01.10.2026). Das Aenderungsprotokoll behaelt dagegen seine eine Quelle.
 */
export const FEED_ARTEN = ["trophaeen_erspielt", "platin_erspielt"] as const;
export type FeedArt = (typeof FEED_ARTEN)[number];

export type FeedTrophaeenZeile = {
	art: FeedArt;
	anzahl: number;
	gold: number;
	silber: number;
	bronze: number;
	platin: string | null;
};

/**
 * Der Satz zur Lesezeit, wie bei den Ereignissen - nie gespeichert (5.2).
 *
 * "12 Trophäen, davon 1 Gold" (Wortlaut des Nutzers vom 01.10.2026).
 * **Bronze wird nie genannt:** Es ist die Grundmenge, die sich aus der
 * Gesamtzahl abziehen laesst, und "12 Trophäen, davon 1 Gold und 11 Bronze"
 * sagt dasselbe zweimal. Genannt wird, was heraussticht - Gold und Silber.
 * Platin hat ohnehin seine eigene Zeile.
 */
export function beschreibeFeedTrophaeen(z: FeedTrophaeenZeile): string {
	if (z.art === "platin_erspielt") return z.platin ? `Platin: ${z.platin}` : "Platin erspielt";

	const wort = z.anzahl === 1 ? "Trophäe" : "Trophäen";

	// Besteht die Zeile NUR aus einer Stufe, wird sie direkt benannt: "1
	// Gold-Trophäe" statt "1 Trophäe, davon 1 Gold" - das sagte dasselbe
	// zweimal (gesehen beim Rendern am 01.10.2026).
	if (z.gold === z.anzahl) return `${z.anzahl} Gold-${wort}`;
	if (z.silber === z.anzahl) return `${z.anzahl} Silber-${wort}`;

	const davon: string[] = [];
	if (z.gold) davon.push(`${z.gold} Gold`);
	if (z.silber) davon.push(`${z.silber} Silber`);

	return davon.length > 0
		? `${z.anzahl} ${wort}, davon ${davon.join(" und ")}`
		: `${z.anzahl} ${wort}`;
}
