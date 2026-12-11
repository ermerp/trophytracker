import { Hono } from "hono";
import { ZuVieleAnweisungen, type HuellenNeu, type ZielNeu, type ZielZeile } from "../db/scan";
import { normalisiereEan, pruefzifferStimmt } from "../domain/ean";
import { heuteIso, metadatenAus, normalisiereTrefferliste, type IgdbKandidat } from "../domain/igdb";
import { bestertitel, mehrheitstreffer, sammlungstreffer, vorbereiten } from "../domain/scan-titel";
import { anzeigeTitel, istErlaubtePlattform, type Plattform } from "../domain/titel";
import { EbayKonfigError, EbayRateError, meldungFuer } from "../ebay/client";
import { IgdbKonfigError, IgdbRateError } from "../igdb/client";
import { meldungFuer as igdbMeldung } from "../sync/igdb";
import type { AppEnv } from "../types";
import { ohneZugang } from "./igdb";
import { absichtenFuerHuelle } from "./ownership";
import { liesJson } from "./validierung";

/**
 * Barcode-Erfassung (Abschnitt 9, Stufe 17).
 *
 * Aufloesungskette 9.2: erst ean_mapping (Stufe 1), dann market_offer
 * (Stufe 2, ab Stufe 20 gefuellt), seit Stufe 17c eBay live
 * (GET /:ean/online, Stufe 3); die Titelsuche in der Sammlung macht die
 * Oberflaeche ueber GET /api/games?search=, das Anlegen ueber
 * POST /api/games wie in der Sammlung. Ein unbekannter Code wird seit
 * Stufe 17d nicht gespeichert (9.3).
 *
 * Zuordnen legt die Disc UND das Mapping an: Wer einen Code zuordnet, hat die
 * Disc in der Hand. Die Disc laeuft durch OwnershipRepository.exemplarAnweisungen
 * mit anlass 'scan' (Protokoll 8.5) und erledigt wie jedes Erfassen offene
 * Kauf- und Wunscheintraege (absichtenErledigen, Abschnitt 5). Steht am
 * Release schon eine Disc ohne Code, bekommt sie den Code (Nachtrag f2a).
 */

function eanAus(roh: string): string | null {
	const ean = normalisiereEan(decodeURIComponent(roh));
	return ean && pruefzifferStimmt(ean) ? ean : null;
}

/** Hoechstens so viele Spiele je Huelle: eine Collection hat zwei bis vier, und jede Disc kostet vier Anweisungen im Batch. */
export const HOECHSTENS_ZIELE = 6;

/**
 * Ein Ziel des Zuordnens: ein vorhandenes Release, ein Spiel der Sammlung auf
 * einer Plattform, oder - seit Nachtrag f1j - ein IGDB-Eintrag auf einer
 * Plattform: ein Spiel einer Collection, das die Sammlung noch nicht hat.
 */
type Ziel = { releaseId: number } | { spielId: number; plattform: Plattform } | { igdbId: number; plattform: Plattform };

function zielAus(z: unknown): { ziel: Ziel } | { fehler: string } {
	if (typeof z !== "object" || z === null) return { fehler: "Ein Ziel muss ein Objekt sein." };
	const o = z as Record<string, unknown>;
	const arten = [o.releaseId !== undefined, o.spielId !== undefined, o.igdbId !== undefined].filter(Boolean).length;
	if (arten !== 1 || (o.releaseId !== undefined && o.plattform !== undefined)) {
		return { fehler: "Entweder releaseId, spielId mit plattform oder igdbId mit plattform angeben." };
	}
	if (o.releaseId !== undefined) {
		const releaseId = Number(o.releaseId);
		if (!Number.isInteger(releaseId) || releaseId <= 0) return { fehler: "Feld 'releaseId' ist ungültig." };
		return { ziel: { releaseId } };
	}
	if (typeof o.plattform !== "string" || !istErlaubtePlattform(o.plattform)) {
		return { fehler: `Unbekannte Plattform: ${String(o.plattform)}` };
	}
	if (o.igdbId !== undefined) {
		const igdbId = Number(o.igdbId);
		if (!Number.isInteger(igdbId) || igdbId <= 0) return { fehler: "Feld 'igdbId' ist ungültig." };
		return { ziel: { igdbId, plattform: o.plattform } };
	}
	const spielId = Number(o.spielId);
	if (!Number.isInteger(spielId) || spielId <= 0) return { fehler: "Feld 'spielId' ist ungültig." };
	return { ziel: { spielId, plattform: o.plattform } };
}

/**
 * Wohin die Disc eines Ziels kommt, als Schluessel: das Release, sonst Spiel
 * und Plattform (das Release entsteht erst), sonst der IGDB-Eintrag. Zweimal
 * derselbe Schluessel waere zweimal dasselbe Release - auch, wenn ein
 * IGDB-Eintrag auf ein Spiel zeigt, das schon als Spiel in der Liste steht.
 */
function zielSchluessel(l: ZielZeile | ZielNeu): string {
	if ("neu" in l) return `igdb/${l.igdb_id}/${l.platform}`;
	return l.release_id !== null ? `r/${l.release_id}` : `s/${l.game_id}/${l.platform}`;
}

function offenerScan(z: { ean: string; scan_count: number; first_seen_at: string; last_seen_at: string }) {
	return { ean: z.ean, scans: z.scan_count, zuerstAm: z.first_seen_at, zuletztAm: z.last_seen_at };
}

export const scanRoutes = new Hono<AppEnv>()
	.post("/", async (c) => {
		const k = await liesJson(c);
		if (!k) return c.json({ fehler: "Ungültiges JSON." }, 400);
		const ean = normalisiereEan(k.ean);
		if (!ean) return c.json({ fehler: "EAN muss aus 8 bis 14 Ziffern bestehen." }, 400);
		if (!pruefzifferStimmt(ean)) return c.json({ fehler: "Die Prüfziffer stimmt nicht – vermutlich ein Tippfehler." }, 400);

		const { mapping, angebot, huelle } = await c.var.repos.scan.aufloesen(ean);
		if (mapping) {
			return c.json({
				ean,
				treffer: "mapping",
				release: {
					releaseId: mapping.release_id,
					spielId: mapping.game_id,
					titel: mapping.title,
					plattform: mapping.platform,
					bild: mapping.cover_url,
					exemplare: mapping.exemplare,
				},
				// Alle Spiele der Huelle (Nachtrag f1h): die Releases, deren Disc
				// diesen Code traegt, und das Mapping-Release - dieses vorn.
				huelle: huelle.map((h) => ({
					releaseId: h.release_id,
					spielId: h.game_id,
					titel: h.title,
					plattform: h.platform,
					bild: h.cover_url,
					exemplare: h.exemplare,
				})),
				scans: 0,
			});
		}
		// Seit Stufe 17d wird ein unbekannter Code NICHT mehr weggeschrieben:
		// Ein Code ohne seine Huelle war spaeter nicht mehr zuzuordnen, die
		// Liste offener Scans erzeugte damit Arbeit statt Nutzen (Entscheidung
		// des Nutzers vom 21.09.2026). Wer jetzt nicht zuordnen kann, scannt
		// die Disc spaeter erneut.
		if (angebot) {
			return c.json({ ean, treffer: "angebot", angebot: { titel: angebot.title_raw, plattform: angebot.platform_raw }, scans: 0 });
		}
		return c.json({ ean, treffer: "keiner", scans: 0 });
	})

	/**
	 * Einen Code live aufloesen (Stufe 17c, Abschnitt 9.2).
	 *
	 * Bewusst eine eigene Route und nicht Teil von POST /api/scan: Der lokale
	 * Treffer soll sofort da sein, und ein langsames oder totes eBay darf das
	 * Scannen nicht aufhalten. Die Oberflaeche ruft erst, wenn lokal nichts
	 * gefunden wurde.
	 *
	 * Geantwortet wird mit einem *Vorschlag*, nie mit einer Zuordnung: Titel,
	 * die passenden Spiele der Sammlung und - bei einer Mehrheit unter den
	 * Angeboten - das eine Ziel. Zugeordnet wird ueber POST /:ean/assign,
	 * also durch den Nutzer (Abschnitt 7).
	 *
	 * Kennt eBay den Code nicht, kommt upcitemdb als Rueckfall - genau einmal
	 * und ohne je zu werfen (Stufe 17d). Gespeichert wird nichts: Seit die
	 * offenen Scans weg sind, ist ein Titel ohne Zuordnung kein Datum, das
	 * aufzubewahren waere.
	 */
	.get("/:ean/online", async (c) => {
		const ean = eanAus(c.req.param("ean"));
		if (!ean) return c.json({ fehler: "Ungültige EAN." }, 400);
		if (!c.var.ebay.konfiguriert()) {
			return c.json({ fehler: "eBay-Zugangsdaten sind nicht hinterlegt." }, 503);
		}

		let titel: string[];
		try {
			titel = await c.var.ebay.titelZuGtin(ean);
		} catch (fehler) {
			const status = fehler instanceof EbayKonfigError ? 503 : fehler instanceof EbayRateError ? 503 : 502;
			return c.json({ fehler: meldungFuer(fehler) }, status);
		}

		// Rueckfall, nur wenn eBay den Code nicht kennt: upcitemdb drosselt
		// hart, wird aber selten gebraucht - und wirft nie.
		let quelle = "ebay";
		if (titel.length === 0) {
			const einer = await c.var.upc.titelZuGtin(ean);
			if (einer) {
				titel = [einer];
				quelle = "upcitemdb";
			}
		}

		// Kein Angebot ist ein Ergebnis, kein Fehler.
		const sammlung = titel.length > 0 ? vorbereiten(await c.var.repos.games.alleTitel()) : [];
		const gewaehlt = bestertitel(titel, sammlung);

		const { spiel } = mehrheitstreffer(titel, sammlung);
		const alle = gewaehlt ? sammlungstreffer(gewaehlt, sammlung).treffer : [];
		const kandidaten = [];
		for (const t of spiel && !alle.some((a) => a.spielId === spiel.spielId) ? [spiel, ...alle] : alle) {
			const releases = await c.var.repos.games.releasesFuerScan(t.spielId);
			kandidaten.push({
				spielId: t.spielId,
				titel: t.titel,
				// Cover und Exemplarzahl, damit die Oberflaeche den Treffer wie
				// einen bekannten Code zeigen kann - "das hast du schon" muss
				// auf einen Blick erkennbar sein (9.2).
				bild: releases[0]?.cover_url ?? null,
				releases: releases.map((r) => ({
					releaseId: r.id,
					plattform: r.platform,
					exemplare: r.exemplare,
					// Discs ohne Code (Nachtrag f2a): Das Release ist trotz Disc waehlbar.
					ohneCode: r.ohne_code,
				})),
			});
		}

		return c.json({
			ean,
			quelle,
			angebote: titel.length,
			titel: gewaehlt,
			eindeutig: spiel !== null,
			zielSpielId: spiel?.spielId ?? null,
			kandidaten,
		});
	})

	/**
	 * Zuordnen: Disc(s) und Mapping (9.2). Seit Nachtrag f1h auch fuer eine
	 * Huelle mit mehreren Spielen (Collection-Disc): `ziele` ist eine Liste aus
	 * `{releaseId}` oder `{spielId, plattform}`, jedes Ziel bekommt seine
	 * eigene Disc mit demselben Code (Entscheidung des Nutzers vom 28.11.2026).
	 * Der alte Koerper - ein Ziel ohne Liste - gilt weiter.
	 *
	 * Ablauf und was bei einem Fehler stillsteht:
	 *
	 * 1. Lage aller Ziele in einem Lese-Batch. Fehlt eines: 404. Steht an einem
	 *    schon eine Disc **mit** Code (je Release genau eine): 409 mit diesem
	 *    Release, und es ist **nichts** geschrieben - bei einem einzigen Ziel
	 *    ausser dem Mapping, wie bisher (der Code gehoert zu dem Release).
	 *    Steht dort eine Disc **ohne** Code (Nachtrag f2a), ist das kein 409:
	 *    Sie bekommt den Code, eine zweite Disc entsteht nicht.
	 * 2. Seit Nachtrag f1j: Ziele `{igdbId, plattform}`, die die Sammlung
	 *    noch nicht kennt, in EINER IGDB-Anfrage holen (nur die vier
	 *    Plattformen). Fehlt der Zugang: 503, nichts geschrieben.
	 * 3. Offene Absichten der Releases, die eine neue Disc bekommen, in einem
	 *    Lese-Batch - eine Disc, die schon stand, erledigt keinen Kauf und
	 *    keinen Wunsch (der Besitz war erfasst); bekommen alle Ziele nur den
	 *    Code, entfaellt der Aufruf.
	 * 4. Ein Schreib-Batch: neue Spiele mit IGDB-Verknuepfung, neue Releases,
	 *    Discs oder Code an der Disc ohne Code, erledigte Absichten, Mapping
	 *    (`ScanRepository.huelleErfassen`, Ids vergeben aus der Lage).
	 *    Scheitert er, ist nichts geschrieben - auch kein Code an einer Disc.
	 *    Mit `anhaengen: true` bleibt ein vorhandenes Mapping stehen.
	 *
	 * Die Antwort nennt je Disc `codeNachgetragen` - Rueckgaengig loescht eine
	 * solche Disc nicht, sondern nimmt nur ihren Code zurueck (`scanZurueck`).
	 */
	.post("/:ean/assign", async (c) => {
		const ean = eanAus(c.req.param("ean"));
		if (!ean) return c.json({ fehler: "Ungültige EAN." }, 400);
		const k = await liesJson(c);
		if (!k) return c.json({ fehler: "Ungültiges JSON." }, 400);

		const liste = k.ziele !== undefined;
		if (liste && (k.releaseId !== undefined || k.spielId !== undefined || k.plattform !== undefined)) {
			return c.json({ fehler: "Entweder ziele oder ein einzelnes Ziel angeben." }, 400);
		}
		const roh = liste ? k.ziele : [k];
		if (!Array.isArray(roh) || roh.length === 0 || roh.length > HOECHSTENS_ZIELE) {
			return c.json({ fehler: `Feld 'ziele' muss 1 bis ${HOECHSTENS_ZIELE} Ziele enthalten.` }, 400);
		}
		const ziele: Ziel[] = [];
		for (const z of roh) {
			const g = zielAus(z);
			if ("fehler" in g) return c.json({ fehler: g.fehler }, 400);
			ziele.push(g.ziel);
		}
		// "+ weiteres Spiel dieser Huelle" (Nachtrag f1j): Ein vorhandenes
		// Mapping bleibt, wo es ist - das schon erfasste Spiel der Huelle wird
		// nicht angefasst. Ein fehlender Schluessel heisst "nein", wie bisher.
		if (k.anhaengen !== undefined && typeof k.anhaengen !== "boolean") {
			return c.json({ fehler: "Feld 'anhaengen' muss true oder false sein." }, 400);
		}
		const anhaengen = k.anhaengen === true;

		const { lage: roheLage, naechste } = await c.var.repos.scan.zielLage(ziele);
		const lage: Array<ZielZeile | ZielNeu> = [];
		for (let i = 0; i < ziele.length; i++) {
			const l = roheLage[i];
			if (!l) return c.json({ fehler: "releaseId" in ziele[i] ? "Release nicht gefunden." : "Spiel nicht gefunden." }, 404);
			lage.push(l);
		}
		const schluessel = lage.map(zielSchluessel);
		if (new Set(schluessel).size !== schluessel.length) {
			return c.json({ fehler: "Dasselbe Release steht zweimal in den Zielen." }, 400);
		}

		// Je Release genau eine Disc (Entscheidung des Nutzers vom 27.09.2026).
		// Beim Scannen ist das der haeufigste Fall eines Versehens: dieselbe
		// Huelle zweimal ueber den Leser gezogen. Bei einem Ziel wird das
		// Mapping trotzdem gesetzt - der Code gehoert zu diesem Release, und
		// beim naechsten Scan soll er sofort treffen. Bei mehreren bricht der
		// ganze Zug ab, ohne etwas zu schreiben (Nachtrag f1h). Belegt ist ein
		// Release nur mit einer Disc, die einen Code traegt: Eine Disc ohne
		// Code bekommt ihn (Nachtrag f2a, Entscheidung des Nutzers vom 11.12.2026).
		const belegt = lage.filter((l): l is ZielZeile => !("neu" in l) && l.disc === 1 && l.disc_ohne_code === null);
		if (belegt.length > 0) {
			const b = belegt[0];
			// Beim Anhaengen bleibt das Mapping auch hier, wo es ist.
			if (ziele.length === 1 && !anhaengen) await c.var.repos.scan.zuordnen(ean, b.release_id!, "manuell");
			return c.json(
				{
					fehler:
						ziele.length === 1
							? "Für dieses Release steht schon eine Disc im Regal."
							: `Für ${b.title} (${b.platform}) steht schon eine Disc im Regal – nichts erfasst.`,
					releaseId: b.release_id,
					game_id: b.game_id,
					title: b.title,
					platform: b.platform,
					belegt: belegt.map((x) => x.release_id),
				},
				409,
			);
		}

		// Die Spiele, die die Sammlung noch nicht kennt: EINE Anfrage an IGDB,
		// dieselbe Normalisierung wie jeder Treffer - nur die vier Plattformen
		// (7.6). Titel nach der Regel fuer Spiele ohne Trophaeenliste.
		const igdbNeu = lage.filter((l): l is ZielNeu => "neu" in l);
		const treffer = new Map<number, IgdbKandidat>();
		if (igdbNeu.length > 0) {
			if (!c.var.igdb.konfiguriert()) return ohneZugang(c);
			try {
				for (const t of normalisiereTrefferliste(await c.var.igdb.nachIds(igdbNeu.map((l) => l.igdb_id)))) treffer.set(t.igdbId, t);
			} catch (fehler) {
				const status = fehler instanceof IgdbKonfigError || fehler instanceof IgdbRateError ? 503 : 502;
				return c.json({ fehler: igdbMeldung(fehler) }, status);
			}
			const fehlt = igdbNeu.find((l) => !treffer.has(l.igdb_id));
			if (fehlt) return c.json({ fehler: `IGDB kennt den Eintrag ${fehlt.igdb_id} nicht.` }, 404);
		}

		// Ids fuer alles, was der Zug anlegt - dann steht es mit den Discs in
		// EINEM Batch (`huelleErfassen`).
		let spielId = naechste?.spiel ?? 0;
		let releaseNaechste = naechste?.release ?? 0;
		const neu: { releases: HuellenNeu["releases"][number][]; spiele: HuellenNeu["spiele"][number][] } = { releases: [], spiele: [] };
		const heute = heuteIso();
		const discs: Array<{
			releaseId: number;
			gameId: number;
			titel: string;
			plattform: Plattform;
			bild: string | null;
			releaseNeu: boolean;
			spielNeu: boolean;
			/** Die Disc ohne Code, die den Code bekommt (Nachtrag f2a); null: Es entsteht eine neue. */
			codeAn: number | null;
		}> = [];
		for (const l of lage) {
			if ("neu" in l) {
				const t = treffer.get(l.igdb_id)!;
				const titel = anzeigeTitel(t.name);
				const s = { id: spielId++, releaseId: releaseNaechste++, plattform: l.platform, titel, igdb: metadatenAus(t, heute) };
				neu.spiele.push(s);
				discs.push({ releaseId: s.releaseId, gameId: s.id, titel, plattform: l.platform, bild: t.coverUrl, releaseNeu: true, spielNeu: true, codeAn: null });
			} else if (l.release_id === null) {
				const r = { id: releaseNaechste++, gameId: l.game_id, plattform: l.platform };
				neu.releases.push(r);
				discs.push({ releaseId: r.id, gameId: l.game_id, titel: l.title, plattform: l.platform, bild: l.cover_url, releaseNeu: true, spielNeu: false, codeAn: null });
			} else {
				discs.push({
					releaseId: l.release_id,
					gameId: l.game_id,
					titel: l.title,
					plattform: l.platform,
					bild: l.cover_url,
					releaseNeu: false,
					spielNeu: false,
					codeAn: l.disc_ohne_code,
				});
			}
		}

		// Kauf und Wunsch erledigt nur eine neue Disc (Abschnitt 5) - an einer,
		// die schon stand, war der Besitz erfasst.
		const neueDiscs = discs.filter((d) => d.codeAn === null);
		const gelesen = neueDiscs.length > 0 ? await absichtenFuerHuelle(c.var.repos, neueDiscs) : [];
		const absichten = discs.map((d) => (d.codeAn === null ? gelesen[neueDiscs.indexOf(d)] : { erledigen: [], aufListe: false }));
		let angelegt: Awaited<ReturnType<typeof c.var.repos.scan.huelleErfassen>>;
		try {
			angelegt = await c.var.repos.scan.huelleErfassen(
				ean,
				discs.map((d, i) => (d.codeAn === null ? { releaseId: d.releaseId, erledigen: absichten[i].erledigen } : { releaseId: d.releaseId, codeAn: d.codeAn })),
				discs[0].releaseId,
				neu,
				anhaengen,
			);
		} catch (fehler) {
			if (fehler instanceof ZuVieleAnweisungen) return c.json({ fehler: fehler.message }, 400);
			throw fehler;
		}

		const jeDisc = discs.map((d, i) => ({
			id: angelegt[i].id,
			releaseId: d.releaseId,
			physischStatusGesetzt: angelegt[i].physischStatusGesetzt,
			releaseNeu: d.releaseNeu,
			spielNeu: d.spielNeu,
			// Die Disc stand schon und bekam den Code (Nachtrag f2a) - Rueckgaengig
			// nimmt nur den Code zurueck und loescht sie nie. Nach der Lage, nicht
			// nach `meta.changes`: Haette sie zwischen Lage und Batch einen Code
			// bekommen (ein Nutzer, Millisekunden), darf Rueckgaengig sie erst recht
			// nicht loeschen.
			codeNachgetragen: d.codeAn !== null,
			spiel: { spielId: d.gameId, titel: d.titel, plattform: d.plattform },
			bild: d.bild,
			absichtenErledigt: absichten[i].erledigen.map((e) => ({ id: e.id, art: e.kind, titel: e.titel })),
			aufListe: absichten[i].aufListe,
		}));
		const erste = jeDisc[0];
		return c.json(
			{
				// Die erste Disc oben, wie vor f1h - ein alter Stand der Oberflaeche liest nur das.
				id: erste.id,
				ean,
				releaseId: erste.releaseId,
				physischStatusGesetzt: erste.physischStatusGesetzt,
				spiel: erste.spiel,
				absichtenErledigt: jeDisc.flatMap((d) => d.absichtenErledigt),
				aufListe: erste.aufListe,
				discs: jeDisc,
			},
			201,
		);
	})

	/**
	 * Nur das Mapping setzen, ohne Disc (Nachtrag f2a) - fuer Rueckgaengig im
	 * Scanner, das ein ueberschriebenes Mapping zurueckbringt. Bis f2a lief das
	 * ueber das Zuordnen, das an einem Release mit Disc 409 antwortete und das
	 * Mapping trotzdem setzte; traegt die Disc dort keinen Code, haengte es ihn
	 * seit f2a an - Rueckgaengig haette etwas geschrieben, das vorher nicht da war.
	 */
	.put("/:ean", async (c) => {
		const ean = eanAus(c.req.param("ean"));
		if (!ean) return c.json({ fehler: "Ungültige EAN." }, 400);
		const k = await liesJson(c);
		if (!k) return c.json({ fehler: "Ungültiges JSON." }, 400);
		const releaseId = Number(k.releaseId);
		if (!Number.isInteger(releaseId) || releaseId <= 0) return c.json({ fehler: "Feld 'releaseId' ist ungültig." }, 400);
		if (!(await c.var.repos.scan.releaseKopf(releaseId))) return c.json({ fehler: "Release nicht gefunden." }, 404);
		await c.var.repos.scan.zuordnen(ean, releaseId, "manuell");
		return c.json({ ean, releaseId });
	})

	.delete("/:ean", async (c) => {
		const ean = eanAus(c.req.param("ean"));
		if (!ean) return c.json({ fehler: "Ungültige EAN." }, 400);
		if (!(await c.var.repos.scan.mappingLoeschen(ean))) return c.json({ fehler: "Keine Zuordnung zu dieser EAN." }, 404);
		return c.json({ ean, geloescht: true });
	});
