import { Hono, type Context } from "hono";
import type { KaufSchluessel, KaufListenZeile, UebernahmePlan } from "../db/kaeufe";
import type { PlanZeile } from "../db/plan";
import { KAEUFE_JE_AUFRUF } from "../db/kaeufe";
import { eindeutigerTreffer, heuteIso, metadatenAus, normalisiereTrefferliste, ordneKandidaten, type IgdbKandidat } from "../domain/igdb";
import { ordneKaeufe, spielDaFuer, wartendeListe, zweifelAus, type SpielDa } from "../domain/kaeufe";
import { anzeigeTitel, istErlaubtePlattform, titelSchluessel } from "../domain/titel";
import { IgdbKonfigError, IgdbRateError } from "../igdb/client";
import { kandidatenSuchen, meldungFuer } from "../sync/igdb";
import type { AppEnv } from "../types";
import { ohneZugang } from "./antwort";
import { kandidatAntwort } from "./igdb";
import { ABSICHTEN_ARTEN, absichtenAus } from "./ownership";
import { liesJson } from "./validierung";

/**
 * Kaeufe ohne Spiel (Stufe 18t-b, 7.7): die Liste, Ausblenden und
 * Zurueckholen, die IGDB-Auswahl und das Uebernehmen per Tipp.
 *
 * Uebernommen wird nie automatisch (Entscheidung des Nutzers vom 27.11.2026):
 * Die Titelsuche fand am 29.11.2026 24 von 62 Kaeufen eindeutig, und Apps
 * bekamen Fremdkandidaten (*Disney+* -> *Disney Infinity 3.0*). Ein
 * eindeutiger Treffer wird deshalb nur vorgewaehlt.
 *
 * Das Rueckgaengig des Uebernehmens braucht keine eigene Route - es ist das
 * des Scanners (9.1): erledigte Eintraege per `PATCH /api/plans/:id` wieder
 * oeffnen, dann `DELETE /api/games/:id` (neues Spiel) oder
 * `DELETE /api/releases/:id` (ergaenztes Release). Das Loeschen nimmt die
 * Berechtigung (CASCADE) und die angehaengte Liste (zurueck in die Zuordnung)
 * mit und oeffnet den Kauf wieder: `psn_purchase_open.release_id` ist
 * `ON DELETE SET NULL` (Migration 0043).
 *
 * Ausnahme seit Nachtrag 18t-c: Ein Kauf, der am VORHANDENEN Release vermerkt
 * wurde (`ziel.art = 'vermerken'`), hat nichts Neues zum Loeschen - das
 * Release stand schon da. Sein Rueckgaengig ist `POST /kaeufe/zuruecknehmen`
 * (Berechtigung und Marke), davor dieselben `PATCH /api/plans/:id`.
 */

type C = Context<AppEnv>;

function eintragAntwort(z: KaufListenZeile, spielDa: SpielDa[]) {
	return {
		entitlementId: z.entitlement_id,
		plattform: z.platform,
		titel: z.title_name,
		// null bei einem ausgeblendeten Kauf, den Sony nicht mehr nennt.
		seit: z.first_seen_at,
		konzept: z.hat_konzept === 1,
		ausgeblendet: z.hidden_at !== null,
		ausgeblendetAm: z.hidden_at,
		spielDa,
	};
}

/** Liest einen Kauf-Schluessel; null, wenn er nicht taugt. */
function schluesselAus(roh: unknown): KaufSchluessel | null {
	const k = roh as { entitlementId?: unknown; plattform?: unknown } | null;
	if (typeof k?.entitlementId !== "string" || k.entitlementId.trim() === "" || k.entitlementId.length > 200) return null;
	if (typeof k.plattform !== "string" || !istErlaubtePlattform(k.plattform)) return null;
	return { entitlementId: k.entitlementId, platform: k.plattform };
}

/** `{ kaeufe: [...] }` mit 1 bis KAEUFE_JE_AUFRUF Schluesseln. */
async function listeAus(c: C): Promise<KaufSchluessel[] | { fehler: string }> {
	const k = await liesJson(c);
	if (!k) return { fehler: "Ungültiges JSON." };
	if (!Array.isArray(k.kaeufe) || k.kaeufe.length === 0) return { fehler: "Feld 'kaeufe' fehlt oder ist leer." };
	if (k.kaeufe.length > KAEUFE_JE_AUFRUF) return { fehler: `Höchstens ${KAEUFE_JE_AUFRUF} Käufe auf einmal.` };
	const raus: KaufSchluessel[] = [];
	for (const roh of k.kaeufe) {
		const s = schluesselAus(roh);
		if (!s) return { fehler: "Jeder Kauf braucht entitlementId und eine Plattform (PS3, PS4, PS5, PSVITA)." };
		raus.push(s);
	}
	return raus;
}

/** IGDB-Fehler dieser Routen: Zugang und Ratenlimit 503 (nur hier, 7.6), sonst 502. */
function igdbFehler(c: C, fehler: unknown) {
	if (fehler instanceof IgdbKonfigError) return ohneZugang(c);
	if (fehler instanceof IgdbRateError) return c.json({ fehler: meldungFuer(fehler) }, 503);
	return c.json({ fehler: meldungFuer(fehler) }, 502);
}

/** Ein Primaerschluessel, den ein anderer Aufruf zwischen Lage und Batch belegt hat. */
function istKollision(fehler: unknown): boolean {
	return fehler instanceof Error && /UNIQUE constraint failed/i.test(fehler.message);
}

export const kaeufeRoutes = new Hono<AppEnv>()
	/**
	 * Die Liste fuer Glocke und Ansicht. `anzahl` bleibt, was die Glocke seit
	 * 18t liest: die offenen, NICHT ausgeblendeten Kaeufe; `eintraege` sind
	 * genau diese (abwaertskompatibel), `ausgeblendet` die zurueckholbaren.
	 * Zwei D1-Aufrufe (`KaeufeRepository.liste`).
	 */
	.get("/kaeufe-offen", async (c) => {
		const { zeilen, spiele } = await c.var.repos.kaeufe.liste();
		const eintraege = zeilen.map((z) => {
			const schluessel = titelSchluessel(z.title_name);
			return { z, schluessel, plattform: z.platform, spielDa: spielDaFuer(z.platform, spiele.get(schluessel) ?? []) };
		});
		const offen = ordneKaeufe(eintraege.filter((e) => e.z.hidden_at === null));
		const ausgeblendet = ordneKaeufe(eintraege.filter((e) => e.z.hidden_at !== null));
		return c.json({
			anzahl: offen.length,
			ausgeblendetAnzahl: ausgeblendet.length,
			eintraege: offen.map((e) => eintragAntwort(e.z, e.spielDa)),
			ausgeblendet: ausgeblendet.map((e) => eintragAntwort(e.z, e.spielDa)),
		});
	})

	/** Mehrere Kaeufe ausblenden; die Antwort zaehlt nur neu ausgeblendete. */
	.post("/kaeufe/ausblenden", async (c) => {
		const liste = await listeAus(c);
		if ("fehler" in liste) return c.json(liste, 400);
		return c.json({ ausgeblendet: await c.var.repos.kaeufe.ausblenden(liste) });
	})

	/** Zurueckholen - auch das Rueckgaengig des Ausblendens, einzeln wie fuer mehrere. */
	.post("/kaeufe/einblenden", async (c) => {
		const liste = await listeAus(c);
		if ("fehler" in liste) return c.json(liste, 400);
		return c.json({ eingeblendet: await c.var.repos.kaeufe.einblenden(liste) });
	})

	/**
	 * IGDB-Kandidaten zu einem Kauf, geordnet wie in der Zuordnung
	 * (`ordneKandidaten` mit der Plattform von Sony, 7.6). `eindeutig` ist der
	 * Vorschlag - vorgewaehlt, nie uebernommen. `q` ersetzt Sonys Rohnamen als
	 * Suchbegriff (Fall c: freie Suche). `zweifel`: IGDB fuehrt den Kauf als
	 * eigenes Spiel, obwohl ein Spiel mit dem Schluessel da ist.
	 */
	.get("/kaeufe/kandidaten", async (c) => {
		const k = schluesselAus({ entitlementId: c.req.query("entitlementId"), plattform: c.req.query("plattform") });
		if (!k) return c.json({ fehler: "entitlementId und plattform (PS3, PS4, PS5, PSVITA) werden gebraucht." }, 400);
		if (!c.var.igdb.konfiguriert()) return ohneZugang(c);
		const kauf = await c.var.repos.kaeufe.kauf(k);
		if (!kauf) return c.json({ fehler: "Kauf nicht gefunden." }, 404);
		const schluesselKauf = titelSchluessel(kauf.title_name);
		const spielDa = spielDaFuer(k.platform, (await c.var.repos.kaeufe.spieleZuSchluesseln([schluesselKauf])).get(schluesselKauf) ?? []);

		const q = (c.req.query("q") ?? "").trim();
		let gefunden: Awaited<ReturnType<typeof kandidatenSuchen>>;
		try {
			gefunden = await kandidatenSuchen(c.var.igdb, q === "" ? kauf.title_name : q);
		} catch (fehler) {
			return igdbFehler(c, fehler);
		}
		// Schluessel aus dem bereinigten Begriff, wie im Abgleich (7.6) und in
		// der Messung vom 29.11.2026.
		const schluessel = titelSchluessel(gefunden.begriff);
		const kandidaten = ordneKandidaten(schluessel, [k.platform], gefunden.kandidaten);
		const eindeutig = eindeutigerTreffer(schluessel, [k.platform], gefunden.kandidaten)?.igdbId ?? null;
		// Je Kandidat das Spiel der Sammlung und, ob es auf der Plattform des
		// Kaufs schon ein Release hat (Nachtrag 18t-c) - weiter EINE Abfrage,
		// sie ersetzt den Lookup von 18t-b.
		const inSammlung = await c.var.repos.kaeufe.kandidatenImBestand(
			kandidaten.map((x) => x.igdbId),
			k.platform,
		);
		return c.json({
			titel: kauf.title_name,
			plattform: k.platform,
			begriff: gefunden.begriff,
			weg: gefunden.weg,
			kandidaten: kandidaten.map((x) => {
				const b = inSammlung.get(x.igdbId);
				return { ...kandidatAntwort(x), spielId: b?.spielId ?? null, releaseDa: b?.releaseDa ?? null };
			}),
			eindeutig,
			spielDa,
			zweifel: zweifelAus(eindeutig, spielDa),
		});
	})

	/**
	 * Einen Kauf uebernehmen (per Tipp, nie automatisch). `ziel`:
	 * - `{ art: 'ergaenzen', gameId }` - Release der Plattform von Sony am
	 *   vorhandenen Spiel;
	 * - `{ art: 'neu', igdbId }` - Spiel und Release, verknuepft wie in der
	 *   Zuordnung; kennt die Sammlung den IGDB-Eintrag schon, wird dort
	 *   ergaenzt (wie `POST /api/games`);
	 * - `{ art: 'neu', igdbId: null }` - ohne IGDB, nur auf ausdruecklichen
	 *   Tipp. Ein FEHLENDES `igdbId` ist ein `400`, kein "ohne IGDB"
	 *   (CLAUDE.md: fehlender Schluessel und `null` sind zweierlei);
	 * - `{ art: 'vermerken', releaseId }` (Nachtrag 18t-c) - das Spiel hat auf
	 *   der Plattform des Kaufs SCHON ein Release (der Titelschluessel traf
	 *   nicht, "AutoChess" gegen "Auto Chess"): nur die Berechtigung `kauf`
	 *   und die Marke, siehe `vermerken` unten. Nur auf den Tipp des Nutzers
	 *   an genau diesem Kandidaten - vorgewaehlt wie jeder Treffer nur, wenn
	 *   er eindeutig ist (eine *Open Beta* traf am 29.11.2026 ein Spiel mit
	 *   Release).
	 *
	 * Dazu in DEMSELBEN Batch: Berechtigung `kauf` mit erledigten Kauf- und
	 * Wunscheintraegen (Abschnitt 5), Sonys Produkt-Id am Release, die eine
	 * wartende Trophaeenliste mit Schluessel und Plattform des Kaufs, die Marke
	 * am Kauf. Die Antwort traegt, was das Rueckgaengig braucht (Kopf dieser
	 * Datei).
	 */
	.post("/kaeufe/uebernehmen", async (c) => {
		const k = await liesJson(c);
		if (!k) return c.json({ fehler: "Ungültiges JSON." }, 400);
		const schluessel = schluesselAus(k);
		if (!schluessel) return c.json({ fehler: "entitlementId und plattform (PS3, PS4, PS5, PSVITA) werden gebraucht." }, 400);
		const ziel = k.ziel as Record<string, unknown> | null | undefined;
		if (ziel === null || typeof ziel !== "object") return c.json({ fehler: "Feld 'ziel' fehlt." }, 400);

		if (ziel.art === "vermerken") return vermerken(c, schluessel, ziel);

		let lookup: { gameId: number } | { igdbId: number } | null;
		let igdbId: number | null = null;
		if (ziel.art === "ergaenzen") {
			const gameId = Number(ziel.gameId);
			if (!Number.isInteger(gameId) || gameId <= 0) return c.json({ fehler: "Feld 'ziel.gameId' fehlt oder ist ungültig." }, 400);
			lookup = { gameId };
		} else if (ziel.art === "neu") {
			if (!("igdbId" in ziel) || ziel.igdbId === undefined) {
				return c.json({ fehler: "Feld 'ziel.igdbId' fehlt - null heißt ausdrücklich „ohne IGDB“." }, 400);
			}
			if (ziel.igdbId !== null) {
				igdbId = Number(ziel.igdbId);
				if (!Number.isInteger(igdbId) || igdbId <= 0) return c.json({ fehler: "Feld 'ziel.igdbId' ist ungültig." }, 400);
			}
			lookup = igdbId === null ? null : { igdbId };
		} else {
			return c.json({ fehler: "ziel.art muss 'ergaenzen', 'neu' oder 'vermerken' sein." }, 400);
		}

		const lage = await c.var.repos.kaeufe.uebernahmeLage(schluessel, lookup);
		if (!lage.kauf) return c.json({ fehler: "Kauf nicht gefunden." }, 404);
		if (lage.kauf.release_id !== null) return c.json({ fehler: "Dieser Kauf ist schon übernommen.", releaseId: lage.kauf.release_id }, 409);
		if (lage.kauf.ausgeblendet === 1) return c.json({ fehler: "Dieser Kauf ist ausgeblendet - erst zurückholen." }, 409);

		let spiel: UebernahmePlan["spiel"];
		let titel: string;
		let treffer: IgdbKandidat | null = null;
		const liste = wartendeListe(lage.listen);
		if (ziel.art === "ergaenzen" || lage.ziel !== null) {
			// Ergaenzen - oder "neu" mit einem IGDB-Eintrag, den die Sammlung schon kennt.
			if (!lage.ziel) return c.json({ fehler: "Spiel nicht gefunden." }, 404);
			if (lage.ziel.belegt === 1) return c.json({ fehler: "Dieses Spiel hat auf der Plattform bereits ein Release." }, 409);
			spiel = { neu: false, id: lage.ziel.id };
			titel = lage.ziel.title;
		} else {
			if (igdbId !== null) {
				if (!c.var.igdb.konfiguriert()) return ohneZugang(c);
				try {
					treffer = normalisiereTrefferliste(await c.var.igdb.nachIds([igdbId]))[0] ?? null;
				} catch (fehler) {
					return igdbFehler(c, fehler);
				}
				// normalisiereTrefferliste laesst nur die vier Plattformen durch (7.6).
				if (!treffer) return c.json({ fehler: "IGDB kennt diesen Eintrag nicht." }, 404);
			}
			// Titelregel (7.6): Mit Trophaeenliste der Titel von Sonys Liste,
			// sonst der IGDB-Name, ohne IGDB Sonys Kaufname - jeweils bereinigt.
			titel = anzeigeTitel(liste ? liste.title_name : treffer ? treffer.name : lage.kauf.title_name);
			spiel = { neu: true, id: lage.naechsteSpielId, titel };
		}

		// Kauf und Wunsch erledigt ein digitaler Kauf nur an einem Release mit
		// Disc-Fassung `nein` (Nachtrag f1p, Abschnitt 5) - das neue Release
		// steht auf `unbekannt`, also erledigt das Uebernehmen nichts. Bis f1p
		// erledigte es Kauf und Wunsch am Spiel wie eine Disc.
		const absichten: { erledigen: PlanZeile[]; aufListe: boolean } = { erledigen: [], aufListe: false };

		let ergebnis;
		try {
			ergebnis = await c.var.repos.kaeufe.uebernehmen({
				kauf: { entitlementId: schluessel.entitlementId, platform: schluessel.platform, productId: lage.kauf.product_id },
				spiel,
				releaseId: lage.naechsteReleaseId,
				liste: liste?.np_communication_id ?? null,
				igdb: treffer ? metadatenAus(treffer, heuteIso()) : null,
				erledigen: absichten.erledigen,
			});
		} catch (fehler) {
			if (istKollision(fehler)) return c.json({ fehler: "Die Sammlung hat sich eben geändert - bitte noch einmal." }, 409);
			throw fehler;
		}
		// Frisch zugeordnete Listen bekommen ihre Vorbelegung (4.2) und
		// landen in der Pruefliste (8.1) - wie in der Zuordnung.
		if (ergebnis.listeAngehaengt) {
			await c.var.repos.playStatus.vorbelegen();
			await c.var.repos.review.einreihen();
		}
		return c.json(
			{
				spielId: spiel.id,
				spielNeu: spiel.neu,
				releaseId: lage.naechsteReleaseId,
				plattform: schluessel.platform,
				titel,
				igdbVerknuepft: treffer !== null,
				berechtigungId: ergebnis.berechtigungId,
				listeAngehaengt: ergebnis.listeAngehaengt ? liste!.np_communication_id : null,
				// Mehrere wartende Listen passen: keine angehaengt, die Zuordnung entscheidet.
				listenMehrdeutig: lage.listen.length > 1 ? lage.listen.length : 0,
				absichtenErledigt: absichten.erledigen.map((e) => ({ id: e.id, art: e.kind, titel: e.titel })),
				aufListe: absichten.aufListe,
			},
			201,
		);
	})

	/**
	 * Das Rueckgaengig des Vermerkens (Nachtrag 18t-c): `{ entitlementId,
	 * plattform, berechtigungId }` - die Id aus der Antwort des Vermerkens,
	 * `null`, wenn es keine neue Berechtigung anlegte (das Release trug
	 * schon `kauf`). Ein FEHLENDES `berechtigungId` ist ein `400`: Es sagt
	 * nicht "keine", es fehlt (CLAUDE.md). Entfernt nur diese Berechtigung
	 * und die Marke; das Release bleibt. Ein Lese-, ein Schreib-Batch.
	 *
	 * Erreicht auch einen uebernommenen Kauf (neues Release); dort oeffnete
	 * es nur die Marke, ohne etwas zu loeschen - die Oberflaeche ruft es nur
	 * nach einem Vermerken, das Rueckgaengig des Uebernehmens ist das Loeschen.
	 */
	.post("/kaeufe/zuruecknehmen", async (c) => {
		const k = await liesJson(c);
		if (!k) return c.json({ fehler: "Ungültiges JSON." }, 400);
		const schluessel = schluesselAus(k);
		if (!schluessel) return c.json({ fehler: "entitlementId und plattform (PS3, PS4, PS5, PSVITA) werden gebraucht." }, 400);
		if (!("berechtigungId" in k) || k.berechtigungId === undefined) {
			return c.json({ fehler: "Feld 'berechtigungId' fehlt - null heißt „keine neu angelegt“." }, 400);
		}
		let berechtigungId: number | null = null;
		if (k.berechtigungId !== null) {
			berechtigungId = Number(k.berechtigungId);
			if (!Number.isInteger(berechtigungId) || berechtigungId <= 0) return c.json({ fehler: "Feld 'berechtigungId' ist ungültig." }, 400);
		}
		const lage = await c.var.repos.kaeufe.zuruecknahmeLage(schluessel, berechtigungId);
		if (!lage.kauf) return c.json({ fehler: "Kauf nicht gefunden." }, 404);
		const releaseId = lage.kauf.release_id;
		if (releaseId === null) return c.json({ fehler: "Dieser Kauf ist nicht vermerkt." }, 409);
		if (berechtigungId !== null) {
			const b = lage.berechtigung;
			// Nur die eigene Zeile des Vermerkens: am markierten Release, Kauf, von PSN.
			if (!b || b.release_id !== releaseId || b.source !== "kauf" || b.herkunft !== "psn") {
				return c.json({ fehler: "Diese Berechtigung gehört nicht zu diesem Vermerk." }, 409);
			}
		}
		const e = await c.var.repos.kaeufe.zuruecknehmen({ kauf: schluessel, releaseId, berechtigungId });
		return c.json({ releaseId, berechtigungEntfernt: e.entfernt, geoeffnet: e.geoeffnet });
	});

/**
 * Einen Kauf am VORHANDENEN Release vermerken (Nachtrag 18t-c). Prueft:
 * Kauf da, offen, nicht ausgeblendet; Release da (404) und auf der
 * Plattform des Kaufs (409). Traegt das Release schon `kauf`, wird nur die
 * Marke gesetzt - keine zweite Berechtigung, kein Ereignis, nichts erledigt
 * (es entsteht kein Besitz). Sonst `kauf` mit Herkunft `psn` und, wenn die
 * Disc-Fassung `nein` ist, die erledigten Kauf- und Wunscheintraege
 * (Abschnitt 5, Nachtrag f1p, `ERFUELLT_DURCH`). Ein Lese-, ein Schreib-Batch.
 */
async function vermerken(c: C, schluessel: KaufSchluessel, ziel: Record<string, unknown>) {
	const releaseId = Number(ziel.releaseId);
	if (!Number.isInteger(releaseId) || releaseId <= 0) return c.json({ fehler: "Feld 'ziel.releaseId' fehlt oder ist ungültig." }, 400);
	const lage = await c.var.repos.kaeufe.vermerkLage(schluessel, releaseId, ABSICHTEN_ARTEN);
	if (!lage.kauf) return c.json({ fehler: "Kauf nicht gefunden." }, 404);
	if (lage.kauf.release_id !== null) return c.json({ fehler: "Dieser Kauf ist schon übernommen.", releaseId: lage.kauf.release_id }, 409);
	if (lage.kauf.ausgeblendet === 1) return c.json({ fehler: "Dieser Kauf ist ausgeblendet - erst zurückholen." }, 409);
	if (!lage.release) return c.json({ fehler: "Release nicht gefunden." }, 404);
	if (lage.release.platform !== schluessel.platform) {
		return c.json({ fehler: `Das Release ist für ${lage.release.platform}, der Kauf für ${schluessel.platform}.` }, 409);
	}
	const schonKauf = lage.release.kauf_id !== null;
	// Erledigt wird nur, was der Kauf erfuellt (Nachtrag f1p, Abschnitt 5):
	// Disc-Fassung `nein`, gelesen im Lese-Batch (`erfuellt_mit_kauf`).
	const regel = absichtenAus(lage.absichten, releaseId);
	const absichten = schonKauf
		? { erledigen: [], aufListe: false }
		: lage.release.erfuellt_mit_kauf === 1
			? regel
			: { erledigen: [], aufListe: regel.aufListe };
	const e = await c.var.repos.kaeufe.vermerken({
		kauf: schluessel,
		releaseId,
		neueBerechtigung: !schonKauf,
		erledigen: absichten.erledigen,
	});
	return c.json({
		art: "vermerken",
		spielId: lage.release.game_id,
		releaseId,
		plattform: schluessel.platform,
		titel: lage.release.title,
		schonKauf,
		// Nur die NEU angelegte - das Rueckgaengig entfernt genau diese.
		berechtigungId: e.berechtigungId,
		markiert: e.markiert,
		absichtenErledigt: absichten.erledigen.map((x) => ({ id: x.id, art: x.kind, titel: x.titel })),
		aufListe: absichten.aufListe,
	});
}
