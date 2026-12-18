import { Hono } from "hono";
import type { LueckeZeile } from "../db/gaps";
import { istEinlesung, pruefePortion } from "../domain/disc-hinweis";
import { suchbar } from "../domain/titel";
import type { AppEnv } from "../types";
import { idAus } from "./validierung";

/**
 * Use Case 3: Luecken (Abschnitt 12, /api/gaps).
 *
 * Eine Luecke ist eine Tatsache - digital gespielt, Disc-Fassung belegt,
 * nicht im Regal. "Physisch nicht gewuenscht" ist eine Absicht und liegt
 * deshalb als plan_entry kauf/luecke/verworfen bei den uebrigen Absichten
 * (5.3); die View kennzeichnet die Luecke nur, statt sie zu verstecken.
 * Rueckgaengig ist DELETE /api/plans/:id, dieselbe Mechanik wie bei
 * "nicht vorgesehen" im Backlog (5.4). Stufe 15 macht aus dem verworfenen
 * Eintrag per Feld-Update einen offenen auf der Kaufliste.
 *
 * Releases mit unbekannter Disc-Fassung liefert die Route mit
 * (Entscheidung des Nutzers vom 16.09.2026): Die Ansicht zeigt sie
 * getrennt als "moeglicherweise" und laesst dort ja/nein setzen - oder
 * verwerfen, ohne die Frage zu beantworten: Ein verworfener Kaufeintrag
 * haengt am Release, nicht an der Disc-Fassung, und blendet beide Listen aus.
 */

function lueckeAntwort(z: LueckeZeile) {
	return {
		releaseId: z.release_id,
		spielId: z.game_id,
		titel: z.title,
		bild: z.cover_url,
		plattform: z.platform,
		discFassung: z.disc_fassung,
		discQuelle: z.disc_quelle,
		fortschritt: z.progress_pct,
		platin: z.hat_platin === 1,
		eigenerStatus: z.eigener_status,
		/** null heisst unbekannt - nie 0 (Darstellungsregel, Abschnitt 13). */
		besterGebrauchtpreisCents: z.bester_gebrauchtpreis_cents,
		/** Wer das Angebot stellt, fuer "ab 12,77 EUR bei rebuy" (Stufe 20). */
		gebrauchtpreisAnbieter: z.gebrauchtpreis_anbieter,
		gebrauchtpreisUrl: z.gebrauchtpreis_url,
		/** eBays Angebotskennung (Stufe 20h); null heisst: dieses Angebot ist nicht verwerfbar. */
		gebrauchtpreisItemId: z.gebrauchtpreis_item_id,
		/** Wie viele Angebote hier verworfen sind - 0 heisst: nichts zurueckzunehmen. */
		gebrauchtpreisVerworfen: z.gebrauchtpreis_verworfen,
		marktGeprueftAm: z.markt_geprueft_am,
		/** 0 = eBay kennt in der Plattform-Kategorie nichts, null = ungeprueft. */
		marktRohangebote: z.markt_rohangebote,
		/** null heisst unbekannt - zum Sortieren (Stufe 20e-b). */
		kritik: z.critic_score,
		/** Spielerwertung (Stufe 20k); null heisst unbekannt. */
		spieler: z.user_score,
		erscheinungsdatum: z.release_date,
		verworfen: z.verworfen === 1,
		planId: z.plan_id,
		/** Offener Kaufeintrag am Release (Nachtrag f2m); null, wenn keiner. */
		aufKaufliste: z.kauf_id,
		/**
		 * Der juengste Recherche-Hinweis (Nachtrag f1r), nur bei unbekannter
		 * Disc-Fassung; null heisst: keiner eingelesen.
		 */
		hinweis:
			z.hinweis_tendenz === null
				? null
				: { tendenz: z.hinweis_tendenz, grund: z.hinweis_grund, quelle: z.hinweis_quelle, sonderfall: z.hinweis_sonderfall },
	};
}

export const gapRoutes = new Hono<AppEnv>()
	/**
	 * Alle Zeilen von v_luecken; verworfene und unbekannte nur mit
	 * `verworfene=1` bzw. `unbekannte=1`. Die Zaehler nennen alles ohne
	 * Ruecksicht auf diese beiden Schalter, damit die Umschalter ihre Anzahl
	 * zeigen koennen.
	 *
	 * `suche` (Nachtrag f1s) filtert dagegen alles mit, Listen wie Zaehler -
	 * wie in Wunsch- und Kaufliste zaehlt die Ansicht nur, was sichtbar ist.
	 * Gefiltert wird nach dem Lesen (Teilstring wie `/api/plans`): Die View
	 * liest ohnehin jede Zeile, ein Filter im SQL spart keine Lesezeile.
	 */
	.get("/", async (c) => {
		const mitVerworfenen = c.req.query("verworfene") === "1";
		const mitUnbekannten = c.req.query("unbekannte") === "1";
		const suche = suchbar((c.req.query("suche") ?? "").trim());
		const zeilen = (await c.var.repos.gaps.liste()).filter((z) => suche === "" || suchbar(z.title).includes(suche));

		const belegt = zeilen.filter((z) => z.disc_fassung === "ja");
		const unbekannt = zeilen.filter((z) => z.disc_fassung === "unbekannt");
		const sichtbar = (liste: LueckeZeile[]) => (mitVerworfenen ? liste : liste.filter((z) => z.verworfen === 0));

		return c.json({
			anzahl: belegt.filter((z) => z.verworfen === 0).length,
			verworfen: zeilen.filter((z) => z.verworfen === 1).length,
			unbekannt: unbekannt.filter((z) => z.verworfen === 0).length,
			/** Wie viele davon einen Recherche-Hinweis tragen - "N von M mit Hinweis" (f1r). */
			mitHinweis: unbekannt.filter((z) => z.verworfen === 0 && z.hinweis_tendenz !== null).length,
			luecken: sichtbar(belegt).map(lueckeAntwort),
			moeglich: mitUnbekannten ? sichtbar(unbekannt).map(lueckeAntwort) : [],
		});
	})

	/**
	 * Recherche-Hinweise einlesen (Nachtrag f1r): eine Portion der Datei,
	 * hoechstens 40 Eintraege, im Format der Datei. Die erste Portion kommt
	 * ohne `einlesung`, der Worker vergibt sie (UTC-Zeitstempel) und nennt sie
	 * in der Antwort; Folgeportionen schicken sie mit. Uebersprungen wird, was
	 * die Pruefung abweist, und ein Release, das es nicht gibt oder dessen
	 * Disc-Fassung nicht `unbekannt` ist.
	 */
	.post("/hinweise", async (c) => {
		const koerper = await c.req.json().catch(() => undefined);
		if (koerper === undefined) return c.json({ fehler: "Die Datei ist kein gültiges JSON." }, 400);
		const portion = pruefePortion(koerper);
		if ("fehler" in portion) return c.json({ fehler: portion.fehler }, 400);

		const einlesung = portion.einlesung ?? new Date().toISOString();
		const ergebnis = await c.var.repos.gaps.hinweiseEinlesen(einlesung, portion.hinweise);
		const nichtOffen = ergebnis
			.filter((e) => !e.eingelesen)
			.map((e) => ({ releaseId: e.releaseId, grund: "Release unbekannt oder Disc-Fassung schon entschieden." }));
		return c.json({
			einlesung,
			eingelesen: ergebnis.filter((e) => e.eingelesen).length,
			uebersprungen: portion.abgewiesen.length + nichtOffen.length,
			gruende: [...portion.abgewiesen, ...nichtOffen],
		});
	})

	/** "Rueckgaengig" eines Einlesens: loescht genau die Hinweise dieser Einlesung. */
	.delete("/hinweise/:einlesung", async (c) => {
		const einlesung = c.req.param("einlesung");
		if (!istEinlesung(einlesung)) return c.json({ fehler: "Ungültige Kennung der Einlesung." }, 400);
		const geloescht = await c.var.repos.gaps.hinweiseZuruecknehmen(einlesung);
		return c.json({ einlesung, geloescht });
	})

	/** "Physisch nicht gewuenscht": plan_entry kauf/luecke/verworfen (5.3). */
	.post("/:releaseId/verwerfen", async (c) => {
		const releaseId = idAus(c.req.param("releaseId"));
		if (releaseId === null) return c.json({ fehler: "Ungültige Id." }, 400);
		if (!(await c.var.repos.ownership.releaseExistiert(releaseId))) {
			return c.json({ fehler: "Release nicht gefunden." }, 404);
		}

		const vorhanden = await c.var.repos.gaps.kaufEintrag(releaseId);
		if (vorhanden) {
			const grund =
				vorhanden.status === "verworfen"
					? "Diese Lücke ist bereits verworfen."
					: "Für dieses Release gibt es schon einen Kaufeintrag.";
			return c.json({ fehler: grund, eintragId: vorhanden.id }, 409);
		}

		const id = await c.var.repos.plan.anlegen("kauf", { releaseId }, "luecke", { status: "verworfen" });
		return c.json({ id, releaseId, art: "kauf", status: "verworfen", herkunft: "luecke" }, 201);
	});
